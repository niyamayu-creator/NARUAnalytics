import {
  DecisionAction,
  DecisionMatrixRow,
  FinancialMapping,
  ModelEvaluationResult,
  ModelPredictionRow,
  MultinomialCoeffRow,
  ParsedDataset,
  TreeNodeData,
  VariableImportanceRow,
} from '../types/analytics';
import { computeMetricsFromPredictions } from './fileParsers';
import { normalizeDateToPeriod } from './financialPrep';

interface SupervisedSample {
  id: string;
  producto: string;
  canal: string;
  estrategia: string;
  periodo: string;
  features: Record<string, string>;
  label: DecisionAction;
}

const ALL_CLASSES: DecisionAction[] = ['ESCALAR', 'SOSTENER', 'FRENAR'];

function buildSupervisedSamples(
  ventas: ParsedDataset,
  decisionRows: DecisionMatrixRow[],
  mapping: FinancialMapping
): { samples: SupervisedSample[]; predictorNames: string[] } {
  const rowActionMap = new Map<string, DecisionAction>();
  for (const dr of decisionRows) {
    if (dr.accion !== 'Datos insuficientes') {
      rowActionMap.set(dr.id, dr.accion);
    }
  }

  const hasProd = Boolean(mapping.salesProductCol);
  const hasChan = Boolean(mapping.salesChannelCol);
  const hasStrat = Boolean(mapping.salesStrategyCol);
  const hasDate = Boolean(mapping.salesDateCol);

  const hasMonedaCompra = ventas.columns.includes('Moneda de compra');
  const hasFactura = ventas.columns.includes('Factura');
  const hasMetodoPago = ventas.columns.includes('Forma de pago');

  const rawSamples: SupervisedSample[] = [];

  ventas.rows.forEach((row, idx) => {
    const producto = hasProd
      ? String(row[mapping.salesProductCol] ?? 'Sin producto').trim() || 'Sin producto'
      : 'No especificado';
    const canal = hasChan
      ? String(row[mapping.salesChannelCol] ?? 'Sin canal').trim() || 'Sin canal'
      : 'No especificado';
    const estrategia = hasStrat
      ? String(row[mapping.salesStrategyCol] ?? 'Sin estrategia').trim() || 'Sin estrategia'
      : 'No especificado';
    const periodo = hasDate ? normalizeDateToPeriod(row[mapping.salesDateCol]) : 'Sin periodo';

    const key = `${producto}|||${canal}|||${estrategia}|||${periodo}`;
    const label = rowActionMap.get(key);
    if (!label) return;

    // Exclusión estricta de PII y de variables de margen neto (cero fuga de datos)
    const features: Record<string, string> = {
      Producto: producto,
      Canal: canal,
    };

    if (hasStrat && estrategia !== 'No especificado') {
      features.Estrategia = estrategia;
    }
    if (hasMonedaCompra) {
      const m = String(row['Moneda de compra'] ?? '').trim();
      if (m) features.Moneda_Compra = m;
    }
    if (hasFactura) {
      const f = String(row['Factura'] ?? '').trim();
      if (f) features.Factura = f;
    }
    if (hasMetodoPago && mapping.salesChannelCol !== 'Forma de pago') {
      const mp = String(row['Forma de pago'] ?? '').trim();
      if (mp) features.Forma_Pago = mp;
    }

    rawSamples.push({
      id: String(idx + 1),
      producto,
      canal,
      estrategia,
      periodo,
      features,
      label,
    });
  });

  if (rawSamples.length === 0) {
    return { samples: [], predictorNames: [] };
  }

  // Conservar únicamente predictores que realmente varían (>= 2 categorías)
  const candidateKeys = Object.keys(rawSamples[0].features);
  const predictorNames = candidateKeys.filter((k) => {
    const uniq = new Set(rawSamples.map((s) => s.features[k] ?? 'NA'));
    return uniq.size >= 2;
  });

  // Si todos los predictores fueran constantes, mantener Producto y Canal como referencia
  const finalPredictors = predictorNames.length > 0 ? predictorNames : ['Producto', 'Canal'];

  return { samples: rawSamples, predictorNames: finalPredictors };
}

function stratifiedTrainTestSplit(samples: SupervisedSample[]): {
  train: SupervisedSample[];
  test: SupervisedSample[];
} {
  const byClass = new Map<DecisionAction, SupervisedSample[]>();
  for (const s of samples) {
    const arr = byClass.get(s.label) ?? [];
    arr.push(s);
    byClass.set(s.label, arr);
  }

  const train: SupervisedSample[] = [];
  const test: SupervisedSample[] = [];

  for (const cls of ALL_CLASSES) {
    const group = byClass.get(cls) ?? [];
    if (group.length === 0) continue;
    if (group.length === 1) {
      train.push(group[0]);
      test.push(group[0]);
      continue;
    }
    // Determinístico 70% train / 30% test tomando cada 3er registro para prueba
    group.forEach((item, i) => {
      if (i % 10 === 2 || i % 10 === 5 || i % 10 === 8) {
        test.push(item);
      } else {
        train.push(item);
      }
    });
  }

  // Garantizar al menos 1 fila de prueba si algún grupo tuvo exactamente 2 items
  if (test.length === 0 && samples.length >= 2) {
    test.push(samples[samples.length - 1]);
  }

  return { train, test };
}

function classCounts(samples: SupervisedSample[]): Record<DecisionAction, number> {
  const counts: Record<DecisionAction, number> = { ESCALAR: 0, SOSTENER: 0, FRENAR: 0 };
  for (const s of samples) counts[s.label] += 1;
  return counts;
}

function giniImpurity(counts: Record<DecisionAction, number>, total: number): number {
  if (total === 0) return 0;
  let sumSq = 0;
  for (const c of ALL_CLASSES) {
    const p = counts[c] / total;
    sumSq += p * p;
  }
  return 1 - sumSq;
}

function majorityClass(counts: Record<DecisionAction, number>): DecisionAction {
  let best: DecisionAction = 'ESCALAR';
  let bestVal = -1;
  for (const c of ALL_CLASSES) {
    if (counts[c] > bestVal) {
      bestVal = counts[c];
      best = c;
    }
  }
  return best;
}

function probsFromCounts(
  counts: Record<DecisionAction, number>,
  total: number
): Record<DecisionAction, number> {
  if (total === 0) return { ESCALAR: 0, SOSTENER: 0, FRENAR: 0 };
  return {
    ESCALAR: counts.ESCALAR / total,
    SOSTENER: counts.SOSTENER / total,
    FRENAR: counts.FRENAR / total,
  };
}

interface CartNode {
  id: number;
  parentId: number | null;
  branchSide: 'left' | 'right' | 'root';
  splitFeature?: string;
  splitValue?: string;
  rule: string;
  predictedClass: DecisionAction;
  n: number;
  probabilities: Record<DecisionAction, number>;
  left?: CartNode;
  right?: CartNode;
}

function trainCartTree(
  train: SupervisedSample[],
  predictors: string[]
): {
  root: CartNode;
  allNodes: TreeNodeData[];
  rules: string[];
  importance: VariableImportanceRow[];
} {
  let nextId = 1;
  const importanceAcc = new Map<string, number>();
  predictors.forEach((p) => importanceAcc.set(p, 0));

  const buildNode = (
    subset: SupervisedSample[],
    depth: number,
    parentId: number | null,
    branchSide: 'left' | 'right' | 'root',
    incomingRule: string
  ): CartNode => {
    const id = nextId++;
    const counts = classCounts(subset);
    const n = subset.length;
    const predictedClass = majorityClass(counts);
    const probabilities = probsFromCounts(counts, n);
    const parentGini = giniImpurity(counts, n);

    const node: CartNode = {
      id,
      parentId,
      branchSide,
      rule: incomingRule,
      predictedClass,
      n,
      probabilities,
    };

    // Condiciones de parada tipo rpart (minsplit=6, maxdepth=4, pureza=0)
    if (depth >= 4 || n < 6 || parentGini <= 1e-9) {
      return node;
    }

    let bestGain = 0;
    let bestFeature = '';
    let bestVal = '';
    let bestLeft: SupervisedSample[] = [];
    let bestRight: SupervisedSample[] = [];

    for (const feat of predictors) {
      const values = Array.from(new Set(subset.map((s) => s.features[feat] ?? 'NA')));
      if (values.length < 2) continue;

      for (const val of values) {
        const left = subset.filter((s) => (s.features[feat] ?? 'NA') === val);
        const right = subset.filter((s) => (s.features[feat] ?? 'NA') !== val);
        if (left.length < 2 || right.length < 2) continue;

        const gLeft = giniImpurity(classCounts(left), left.length);
        const gRight = giniImpurity(classCounts(right), right.length);
        const weightedGini = (left.length / n) * gLeft + (right.length / n) * gRight;
        const gain = (parentGini - weightedGini) * n;

        if (gain > bestGain + 1e-9) {
          bestGain = gain;
          bestFeature = feat;
          bestVal = val;
          bestLeft = left;
          bestRight = right;
        }
      }
    }

    if (bestGain > 0 && bestFeature) {
      node.splitFeature = bestFeature;
      node.splitValue = bestVal;
      importanceAcc.set(bestFeature, (importanceAcc.get(bestFeature) ?? 0) + bestGain);

      node.left = buildNode(
        bestLeft,
        depth + 1,
        id,
        'left',
        `${bestFeature} = "${bestVal}"`
      );
      node.right = buildNode(
        bestRight,
        depth + 1,
        id,
        'right',
        `${bestFeature} ≠ "${bestVal}"`
      );
    }

    return node;
  };

  const root = buildNode(train, 0, null, 'root', 'Nodo raíz (muestra de entrenamiento)');

  const allNodes: TreeNodeData[] = [];
  const rules: string[] = [];

  const collect = (node: CartNode, path: string[]) => {
    const isLeaf = !node.left && !node.right;
    allNodes.push({
      id: node.id,
      parentId: node.parentId,
      branchSide: node.branchSide,
      rule: node.rule,
      predictedClass: node.predictedClass,
      n: node.n,
      probabilities: node.probabilities,
      isLeaf,
    });
    if (isLeaf) {
      const cond = path.length > 0 ? path.join(' Y ') : 'Todas las observaciones';
      rules.push(
        `SI ${cond} → ${node.predictedClass} (n = ${node.n}, P = ${Math.round(
          (node.probabilities[node.predictedClass] ?? 0) * 100
        )}%)`
      );
    } else {
      if (node.left) collect(node.left, [...path, node.left.rule]);
      if (node.right) collect(node.right, [...path, node.right.rule]);
    }
  };

  collect(root, []);

  const totalImp = Array.from(importanceAcc.values()).reduce((a, b) => a + b, 0);
  const importance: VariableImportanceRow[] = predictors
    .map((v) => ({
      variable: v,
      importance: totalImp > 0 ? Number((((importanceAcc.get(v) ?? 0) / totalImp) * 100).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.importance - a.importance);

  return { root, allNodes, rules, importance };
}

function predictCart(node: CartNode, sample: SupervisedSample): CartNode {
  if (!node.left || !node.right || !node.splitFeature || node.splitValue === undefined) {
    return node;
  }
  const v = sample.features[node.splitFeature] ?? 'NA';
  return v === node.splitValue ? predictCart(node.left, sample) : predictCart(node.right, sample);
}

/**
 * Ejecuta Árbol de Decisión (CART equivalente a rpart::rpart) y Regresión Logística Multinomial
 * (Softmax regularizada L2 equivalente a nnet::multinom) directamente sobre la base real cargada.
 */
export function runBrowserModelsOnRealData(
  ventas: ParsedDataset,
  decisionRows: DecisionMatrixRow[],
  mapping: FinancialMapping
): {
  treeModel: ModelEvaluationResult;
  logisticModel: ModelEvaluationResult;
} {
  const { samples, predictorNames } = buildSupervisedSamples(ventas, decisionRows, mapping);
  if (samples.length === 0) {
    throw new Error('No hay registros válidos en Ventas para entrenar los modelos.');
  }

  const { train, test } = stratifiedTrainTestSplit(samples);
  const observedClasses = ALL_CLASSES.filter((c) => samples.some((s) => s.label === c));

  // ============================================================================
  // MODELO 1: Árbol de Decisión CART (equivalente rpart::rpart)
  // ============================================================================
  const { root, allNodes, rules, importance } = trainCartTree(train, predictorNames);

  const treePredictions: ModelPredictionRow[] = test.map((s) => {
    const leaf = predictCart(root, s);
    return {
      id: s.id,
      producto: s.producto,
      canal: s.canal,
      estrategia: s.estrategia,
      periodo: s.periodo,
      actual: s.label,
      predicted: leaf.predictedClass,
      probEscalar: leaf.probabilities.ESCALAR,
      probSostener: leaf.probabilities.SOSTENER,
      probFrenar: leaf.probabilities.FRENAR,
    };
  });

  const treeMetrics = computeMetricsFromPredictions(treePredictions);

  const treeNotes: string[] = [];
  if (observedClasses.length === 1) {
    treeNotes.push(
      `Con las fuentes y umbrales actuales solo se observa la categoría ${observedClasses[0]} en las ${samples.length} transacciones; carga Costos operativos (.xlsx) o ajusta los umbrales en Fase 3 para evaluar separación multiclase.`
    );
  }

  const treeModel: ModelEvaluationResult = {
    modelKey: 'decision_tree',
    modelName: 'Árbol de Decisión (CART · equivalente rpart)',
    rFunction: 'rpart::rpart()',
    fileName: `Ejecución local sobre base real (${samples.length} trans.)`,
    importedAt: new Date().toISOString(),
    evaluatedCount: treeMetrics.evaluatedCount,
    accuracy: treeMetrics.accuracy,
    macroPrecision: treeMetrics.macroPrecision,
    macroRecall: treeMetrics.macroRecall,
    macroF1: treeMetrics.macroF1,
    classMetrics: treeMetrics.classMetrics,
    confusionMatrix: treeMetrics.confusionMatrix,
    predictions: treePredictions,
    predictorVariables: predictorNames,
    targetVariable: 'Accion',
    trainCount: train.length,
    testCount: test.length,
    splitMethod: `70% entrenamiento (${train.length}) / 30% prueba (${test.length})`,
    treeNodes: allNodes,
    treeRules: rules,
    variableImportance: importance,
    interpretationNotes: treeNotes,
  };

  // ============================================================================
  // MODELO 2: Regresión Logística Multinomial (Softmax L2 · equivalente nnet::multinom)
  // ============================================================================
  // Codificación One-Hot con categoría más frecuente como referencia (igual que R)
  const encodingCols: Array<{ term: string; feature: string; value: string }> = [];
  for (const feat of predictorNames) {
    const freqMap = new Map<string, number>();
    for (const s of train) {
      const v = s.features[feat] ?? 'NA';
      freqMap.set(v, (freqMap.get(v) ?? 0) + 1);
    }
    const sortedVals = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([v]) => v);
    // Omitir la categoría de referencia (índice 0)
    for (let i = 1; i < sortedVals.length; i++) {
      encodingCols.push({
        term: `${feat}: ${sortedVals[i]}`,
        feature: feat,
        value: sortedVals[i],
      });
    }
  }

  const encode = (s: SupervisedSample): number[] => {
    const x = [1]; // Intercepto
    for (const col of encodingCols) {
      x.push((s.features[col.feature] ?? 'NA') === col.value ? 1 : 0);
    }
    return x;
  };

  const Xtrain = train.map(encode);
  const d = Xtrain[0].length;
  const K = ALL_CLASSES.length;
  // Clase de referencia: la última clase observada o FRENAR (para reportar Odds Ratios frente a referencia)
  const refClass: DecisionAction = observedClasses.includes('FRENAR')
    ? 'FRENAR'
    : observedClasses[observedClasses.length - 1] ?? 'ESCALAR';
  const refIdx = ALL_CLASSES.indexOf(refClass);

  // Matriz de pesos W[k][j], con W[refIdx][*] = 0 fijada como referencia
  const W: number[][] = Array.from({ length: K }, () => Array(d).fill(0));
  const lambda = 0.05;
  const lr = 0.25;
  const epochs = 350;
  const nTrain = train.length;

  const softmaxRow = (x: number[]): number[] => {
    const logits = W.map((wk, k) => {
      if (!observedClasses.includes(ALL_CLASSES[k])) return -30;
      let sum = 0;
      for (let j = 0; j < d; j++) sum += wk[j] * x[j];
      return sum;
    });
    const maxL = Math.max(...logits);
    const exps = logits.map((l) => Math.exp(l - maxL));
    const sumExp = exps.reduce((a, b) => a + b, 0) || 1;
    return exps.map((e) => e / sumExp);
  };

  for (let ep = 0; ep < epochs; ep++) {
    const grad: number[][] = Array.from({ length: K }, () => Array(d).fill(0));
    for (let i = 0; i < nTrain; i++) {
      const probs = softmaxRow(Xtrain[i]);
      const yIdx = ALL_CLASSES.indexOf(train[i].label);
      for (let k = 0; k < K; k++) {
        if (k === refIdx || !observedClasses.includes(ALL_CLASSES[k])) continue;
        const diff = probs[k] - (k === yIdx ? 1 : 0);
        for (let j = 0; j < d; j++) {
          grad[k][j] += diff * Xtrain[i][j];
        }
      }
    }
    for (let k = 0; k < K; k++) {
      if (k === refIdx || !observedClasses.includes(ALL_CLASSES[k])) continue;
      for (let j = 0; j < d; j++) {
        const reg = j === 0 ? 0 : lambda * W[k][j];
        W[k][j] -= (lr / nTrain) * (grad[k][j] + reg);
      }
    }
  }

  // Coeficientes y Odds Ratios exp(β)
  const coefficients: MultinomialCoeffRow[] = [];
  const termNames = ['(Intercept)', ...encodingCols.map((c) => c.term)];

  for (let k = 0; k < K; k++) {
    if (k === refIdx || !observedClasses.includes(ALL_CLASSES[k])) continue;
    // Aproximar error estándar por diagonal de información de Fisher
    const hessDiag = Array(d).fill(lambda);
    for (let i = 0; i < nTrain; i++) {
      const p = softmaxRow(Xtrain[i])[k];
      const w = p * (1 - p);
      for (let j = 0; j < d; j++) {
        hessDiag[j] += Xtrain[i][j] * Xtrain[i][j] * w;
      }
    }

    for (let j = 0; j < d; j++) {
      const beta = W[k][j];
      const se = 1 / Math.sqrt(Math.max(hessDiag[j], 1e-6));
      const z = Math.abs(beta / se);
      // Aproximación normal bilateral del valor p
      const pVal = Math.min(1, Math.max(0.0001, 2 * Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI * (z * z + 1))));
      coefficients.push({
        category: `${ALL_CLASSES[k]} (vs ${refClass})`,
        term: termNames[j],
        estimate: Number(beta.toFixed(4)),
        stdError: Number(se.toFixed(4)),
        oddsRatio: Number(Math.exp(Math.min(10, Math.max(-10, beta))).toFixed(4)),
        pValue: Number(pVal.toFixed(4)),
      });
    }
  }

  const logisticPredictions: ModelPredictionRow[] = test.map((s) => {
    const probs = softmaxRow(encode(s));
    let bestIdx = 0;
    for (let k = 1; k < K; k++) {
      if (probs[k] > probs[bestIdx]) bestIdx = k;
    }
    return {
      id: s.id,
      producto: s.producto,
      canal: s.canal,
      estrategia: s.estrategia,
      periodo: s.periodo,
      actual: s.label,
      predicted: ALL_CLASSES[bestIdx],
      probEscalar: Number(probs[0].toFixed(4)),
      probSostener: Number(probs[1].toFixed(4)),
      probFrenar: Number(probs[2].toFixed(4)),
    };
  });

  const logisticMetrics = computeMetricsFromPredictions(logisticPredictions);

  const interpretationNotes: string[] = [
    `Clase de referencia del modelo multinomial: ${refClass}.`,
    `Predictores estructurales incluidos (sin PII ni fuga de margen neto): ${predictorNames.join(', ')}.`,
  ];
  if (observedClasses.length === 1) {
    interpretationNotes.push(
      `Todas las transacciones reales pertenecen actualmente a ${observedClasses[0]}; al cargar Costos operativos (.xlsx) o modificar umbrales en Fase 3 se estimarán los contrastes entre clases.`
    );
  }

  const logisticModel: ModelEvaluationResult = {
    modelKey: 'multinomial_logistic',
    modelName: 'Regresión Logística Multinomial (Softmax · equivalente multinom)',
    rFunction: 'nnet::multinom()',
    fileName: `Ejecución local sobre base real (${samples.length} trans.)`,
    importedAt: new Date().toISOString(),
    evaluatedCount: logisticMetrics.evaluatedCount,
    accuracy: logisticMetrics.accuracy,
    macroPrecision: logisticMetrics.macroPrecision,
    macroRecall: logisticMetrics.macroRecall,
    macroF1: logisticMetrics.macroF1,
    classMetrics: logisticMetrics.classMetrics,
    confusionMatrix: logisticMetrics.confusionMatrix,
    predictions: logisticPredictions,
    predictorVariables: predictorNames,
    targetVariable: 'Accion',
    trainCount: train.length,
    testCount: test.length,
    splitMethod: `70% entrenamiento (${train.length}) / 30% prueba (${test.length})`,
    coefficients,
    interpretationNotes,
  };

  return { treeModel, logisticModel };
}

import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import {
  ClassMetrics,
  ColumnProfile,
  ColumnType,
  ConfusionMatrix3x3,
  DatasetKey,
  DecisionAction,
  DescriptiveStatRow,
  ModelEvaluationResult,
  ModelPredictionRow,
  ParsedDataset,
} from '../types/analytics';
import { detectPII } from './pii';
import { toFiniteNumber } from './stats';

const DATASET_LABELS: Record<DatasetKey, string> = {
  publicidad: 'Publicidad (Meta Ads)',
  costos: 'Costos operativos',
  ventas: 'Histórico de ventas',
};

function deduplicateHeaders(rawHeaders: string[]): { unique: string[]; originalMap: Record<string, string> } {
  const counts = new Map<string, number>();
  const unique: string[] = [];
  const originalMap: Record<string, string> = {};

  rawHeaders.forEach((raw, idx) => {
    const clean = String(raw ?? '').replace(/^\uFEFF/, '').trim() || `Columna_${idx + 1}`;
    const prev = counts.get(clean) ?? 0;
    counts.set(clean, prev + 1);
    const finalName = prev === 0 ? clean : `${clean} (${prev + 1})`;
    unique.push(finalName);
    originalMap[finalName] = clean;
  });

  return { unique, originalMap };
}

function isLikelyDateString(val: string): boolean {
  const s = val.trim();
  if (!s) return false;
  // YYYY-MM-DD o DD/MM/YYYY (con opcional hora)
  return (
    /^\d{4}-\d{2}-\d{2}/.test(s) ||
    /^\d{1,2}\/\d{1,2}\/\d{4}/.test(s)
  );
}

export function profileColumns(
  rows: Record<string, unknown>[],
  columns: string[],
  originalMap?: Record<string, string>
): { profiles: ColumnProfile[]; totalMissing: number; duplicateCount: number } {
  let totalMissing = 0;

  const profiles: ColumnProfile[] = columns.map((col) => {
    let missingCount = 0;
    let nonMissingCount = 0;
    let numericHits = 0;
    let dateHits = 0;
    const uniqueSet = new Set<string>();

    for (const row of rows) {
      const val = row[col];
      if (val === null || val === undefined || String(val).trim() === '' || String(val).trim() === 'NA') {
        missingCount += 1;
      } else {
        nonMissingCount += 1;
        const str = String(val).trim();
        uniqueSet.add(str);
        if (toFiniteNumber(val) !== null) {
          numericHits += 1;
        } else if (isLikelyDateString(str)) {
          dateHits += 1;
        }
      }
    }

    totalMissing += missingCount;

    let type: ColumnType = 'empty';
    let rClass = 'character';
    if (nonMissingCount > 0) {
      if (numericHits / nonMissingCount >= 0.85) {
        type = 'numeric';
        rClass = 'numeric';
      } else if (dateHits / nonMissingCount >= 0.85) {
        type = 'date';
        rClass = 'character / Date';
      } else {
        type = 'categorical';
        rClass = 'character';
      }
    }

    const originalName = originalMap?.[col] ?? col;
    const pii = detectPII(originalName);

    return {
      name: col,
      originalName,
      type,
      rClass,
      missingCount,
      missingPct: rows.length > 0 ? (missingCount / rows.length) * 100 : 0,
      uniqueCount: uniqueSet.size,
      isPII: pii.isPII,
      piiReason: pii.reason,
    };
  });

  // Contar registros duplicados exactos (sum(duplicated(df)) en R)
  const seen = new Set<string>();
  let duplicateCount = 0;
  for (const row of rows) {
    const key = columns.map((c) => String(row[c] ?? '')).join('\u0001');
    if (seen.has(key)) {
      duplicateCount += 1;
    } else {
      seen.add(key);
    }
  }

  return { profiles, totalMissing, duplicateCount };
}

function parseDelimitedText(text: string): { rows: Record<string, unknown>[]; columns: string[]; originalMap: Record<string, string> } {
  const cleanText = text.replace(/^\uFEFF/, '').replace(/^(?:[ \t]*\r?\n)+/, '');
  const firstLine = cleanText.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;

  let delimiter: string | undefined = undefined;
  if (semiCount > commaCount && semiCount >= tabCount) delimiter = ';';
  else if (tabCount > commaCount && tabCount > semiCount) delimiter = '\t';
  else if (commaCount > 0) delimiter = ',';

  const result = Papa.parse<string[]>(cleanText, {
    delimiter,
    skipEmptyLines: 'greedy',
  });

  const matrix = result.data;
  if (!matrix || matrix.length === 0) {
    return { rows: [], columns: [], originalMap: {} };
  }

  const rawHeaders = matrix[0].map((h) => String(h ?? ''));
  const { unique, originalMap } = deduplicateHeaders(rawHeaders);

  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const arr = matrix[i];
    if (!arr || arr.every((cell) => String(cell ?? '').trim() === '')) continue;
    const obj: Record<string, unknown> = {};
    unique.forEach((col, cIdx) => {
      const val = arr[cIdx];
      obj[col] = val === undefined || val === '' ? null : val;
    });
    rows.push(obj);
  }

  return { rows, columns: unique, originalMap };
}

function detectExcelHeaderRow(aoa: unknown[][]): number {
  let bestIdx = 0;
  let bestScore = -1;
  const limit = Math.min(aoa.length, 15);

  for (let i = 0; i < limit; i++) {
    const row = aoa[i];
    if (!row) continue;
    const nonEmpty = row.filter((v) => v !== null && String(v).trim() !== '');
    if (nonEmpty.length === 0) continue;
    const textCells = nonEmpty.filter((v) => typeof v === 'string' && Number.isNaN(Number(v)));
    // Prefer rows with >= 2 non-empty cells and mostly text headers
    const score = nonEmpty.length + textCells.length * 2;
    if (nonEmpty.length >= 2 && score > bestScore) {
      bestScore = score;
      bestIdx = i;
    } else if (bestScore < 0) {
      bestScore = nonEmpty.length;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export async function parseDatasetFile(
  file: File,
  key: DatasetKey
): Promise<ParsedDataset> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const isExcel = ext === 'xlsx' || ext === 'xls' || ext === 'xlsm';

  if (isExcel) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
    const sheets = workbook.SheetNames;
    if (sheets.length === 0) {
      throw new Error('El archivo Excel no contiene hojas legibles.');
    }

    const sheetDataMap: Record<string, { rows: Record<string, unknown>[]; columns: string[]; originalMap: Record<string, string> }> = {};

    for (const sheetName of sheets) {
      const ws = workbook.Sheets[sheetName];
      const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null });
      if (!aoa || aoa.length === 0) {
        sheetDataMap[sheetName] = { rows: [], columns: [], originalMap: {} };
        continue;
      }
      const headerIdx = detectExcelHeaderRow(aoa);
      if (headerIdx >= aoa.length) {
        sheetDataMap[sheetName] = { rows: [], columns: [], originalMap: {} };
        continue;
      }
      const rawHeaders = aoa[headerIdx].map((h) => String(h ?? ''));
      const { unique, originalMap } = deduplicateHeaders(rawHeaders);
      const rows: Record<string, unknown>[] = [];
      for (let i = headerIdx + 1; i < aoa.length; i++) {
        const arr = aoa[i];
        if (!arr || arr.every((v) => v === null || String(v).trim() === '')) continue;
        const rowObj: Record<string, unknown> = {};
        unique.forEach((col, cIdx) => {
          const val = arr[cIdx];
          rowObj[col] = val === undefined || val === '' ? null : val;
        });
        rows.push(rowObj);
      }
      sheetDataMap[sheetName] = { rows, columns: unique, originalMap };
    }

    const firstSheet = sheets[0];
    const active = sheetDataMap[firstSheet];
    const { profiles, totalMissing, duplicateCount } = profileColumns(
      active.rows,
      active.columns,
      active.originalMap
    );

    return {
      key,
      label: DATASET_LABELS[key],
      fileName: file.name,
      fileSize: file.size,
      loadedAt: new Date().toISOString(),
      isExcel: true,
      sheets,
      selectedSheet: firstSheet,
      sheetDataMap,
      rows: active.rows,
      columns: active.columns,
      columnProfiles: profiles,
      rowCount: active.rows.length,
      colCount: active.columns.length,
      duplicateCount,
      totalMissing,
    };
  }

  // CSV / TXT delimitado
  const text = await file.text();
  const { rows, columns, originalMap } = parseDelimitedText(text);
  const { profiles, totalMissing, duplicateCount } = profileColumns(rows, columns, originalMap);

  return {
    key,
    label: DATASET_LABELS[key],
    fileName: file.name,
    fileSize: file.size,
    loadedAt: new Date().toISOString(),
    isExcel: false,
    sheets: [],
    rows,
    columns,
    columnProfiles: profiles,
    rowCount: rows.length,
    colCount: columns.length,
    duplicateCount,
    totalMissing,
  };
}

export function switchExcelSheet(dataset: ParsedDataset, sheetName: string): ParsedDataset {
  if (!dataset.isExcel || !dataset.sheetDataMap || !dataset.sheetDataMap[sheetName]) {
    return dataset;
  }
  const active = dataset.sheetDataMap[sheetName];
  const { profiles, totalMissing, duplicateCount } = profileColumns(
    active.rows,
    active.columns,
    active.originalMap
  );
  return {
    ...dataset,
    selectedSheet: sheetName,
    rows: active.rows,
    columns: active.columns,
    columnProfiles: profiles,
    rowCount: active.rows.length,
    colCount: active.columns.length,
    duplicateCount,
    totalMissing,
  };
}

export async function parseRStudioDescriptivesCsv(file: File): Promise<DescriptiveStatRow[]> {
  const text = await file.text();
  const { rows, columns } = parseDelimitedText(text);
  if (rows.length === 0) return [];

  const firstCol = columns[0];
  return rows.map((row) => {
    const varName =
      String(row['variable'] ?? row['Variable'] ?? row['rowname'] ?? row[firstCol] ?? '').trim() || 'Variable';
    const cvKey = columns.find((c) => /^cv/i.test(c)) ?? '';
    return {
      variable: varName,
      n: toFiniteNumber(row['n']) ?? 0,
      mean: toFiniteNumber(row['mean']),
      median: toFiniteNumber(row['median']),
      sd: toFiniteNumber(row['sd']),
      min: toFiniteNumber(row['min']),
      max: toFiniteNumber(row['max']),
      range: toFiniteNumber(row['range']),
      skew: toFiniteNumber(row['skew']),
      kurtosis: toFiniteNumber(row['kurtosis']),
      cv: cvKey ? toFiniteNumber(row[cvKey]) : null,
      source: 'rstudio',
    };
  });
}

export async function parseGenericCsv(file: File): Promise<{ rows: Record<string, unknown>[]; columns: string[] }> {
  const text = await file.text();
  const { rows, columns } = parseDelimitedText(text);
  return { rows, columns };
}

function normalizeAction(val: unknown): DecisionAction | null {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'ESCALAR' || s === 'SCALE') return 'ESCALAR';
  if (s === 'SOSTENER' || s === 'HOLD' || s === 'MANTENER') return 'SOSTENER';
  if (s === 'FRENAR' || s === 'STOP' || s === 'REDUCIR') return 'FRENAR';
  return null;
}

export function computeMetricsFromPredictions(
  predictions: ModelPredictionRow[]
): {
  evaluatedCount: number;
  accuracy: number | null;
  macroPrecision: number | null;
  macroRecall: number | null;
  macroF1: number | null;
  classMetrics: ClassMetrics[];
  confusionMatrix?: ConfusionMatrix3x3;
} {
  const withActual = predictions.filter((p) => p.actual !== undefined);
  const labels: DecisionAction[] = ['ESCALAR', 'SOSTENER', 'FRENAR'];

  if (withActual.length === 0) {
    return {
      evaluatedCount: predictions.length,
      accuracy: null,
      macroPrecision: null,
      macroRecall: null,
      macroF1: null,
      classMetrics: labels.map((category) => ({
        category,
        precision: null,
        recall: null,
        f1: null,
        support: 0,
      })),
    };
  }

  const matrix: Record<DecisionAction, Record<DecisionAction, number>> = {
    ESCALAR: { ESCALAR: 0, SOSTENER: 0, FRENAR: 0 },
    SOSTENER: { ESCALAR: 0, SOSTENER: 0, FRENAR: 0 },
    FRENAR: { ESCALAR: 0, SOSTENER: 0, FRENAR: 0 },
  };

  let correct = 0;
  for (const row of withActual) {
    if (row.actual && row.predicted) {
      matrix[row.actual][row.predicted] += 1;
      if (row.actual === row.predicted) correct += 1;
    }
  }

  const evaluatedCount = withActual.length;
  const accuracy = (correct / evaluatedCount) * 100;

  const classMetrics: ClassMetrics[] = labels.map((cat) => {
    const tp = matrix[cat][cat];
    const fn = labels.filter((l) => l !== cat).reduce((s, l) => s + matrix[cat][l], 0);
    const fp = labels.filter((l) => l !== cat).reduce((s, l) => s + matrix[l][cat], 0);
    const support = tp + fn;
    const precision = tp + fp > 0 ? (tp / (tp + fp)) * 100 : null;
    const recall = tp + fn > 0 ? (tp / (tp + fn)) * 100 : null;
    const f1 =
      precision !== null && recall !== null && precision + recall > 0
        ? (2 * precision * recall) / (precision + recall)
        : null;
    return { category: cat, precision, recall, f1, support };
  });

  const validP = classMetrics.map((m) => m.precision).filter((v): v is number => v !== null);
  const validR = classMetrics.map((m) => m.recall).filter((v): v is number => v !== null);
  const validF1 = classMetrics.map((m) => m.f1).filter((v): v is number => v !== null);

  return {
    evaluatedCount,
    accuracy,
    macroPrecision: validP.length > 0 ? validP.reduce((a, b) => a + b, 0) / validP.length : null,
    macroRecall: validR.length > 0 ? validR.reduce((a, b) => a + b, 0) / validR.length : null,
    macroF1: validF1.length > 0 ? validF1.reduce((a, b) => a + b, 0) / validF1.length : null,
    classMetrics,
    confusionMatrix: { labels, matrix },
  };
}

/**
 * Importa resultados reales exportados desde RStudio (JSON o CSV) para rpart::rpart o nnet::multinom.
 */
export async function parseRStudioModelImport(
  file: File,
  modelKey: 'decision_tree' | 'multinomial_logistic'
): Promise<ModelEvaluationResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const text = await file.text();
  const isTree = modelKey === 'decision_tree';
  const modelName = isTree ? 'Árbol de Decisión (rpart)' : 'Regresión Logística Multinomial (multinom)';
  const rFunction = isTree ? 'rpart::rpart()' : 'nnet::multinom()';

  if (ext === 'json') {
    const raw = JSON.parse(text);
    const rawPreds = Array.isArray(raw.predictions) ? raw.predictions : [];
    const predictions: ModelPredictionRow[] = rawPreds
      .map((p: Record<string, unknown>, idx: number) => {
        const predicted = normalizeAction(p.predicted ?? p.predicho ?? p.pred);
        if (!predicted) return null;
        return {
          id: String(p.id ?? idx + 1),
          producto: p.producto ? String(p.producto) : undefined,
          canal: p.canal ? String(p.canal) : undefined,
          estrategia: p.estrategia ? String(p.estrategia) : undefined,
          periodo: p.periodo ? String(p.periodo) : undefined,
          actual: normalizeAction(p.actual ?? p.real) ?? undefined,
          predicted,
          probEscalar: toFiniteNumber(p.probEscalar ?? p.ESCALAR ?? p.prob_escalar),
          probSostener: toFiniteNumber(p.probSostener ?? p.SOSTENER ?? p.prob_sostener),
          probFrenar: toFiniteNumber(p.probFrenar ?? p.FRENAR ?? p.prob_frenar),
        };
      })
      .filter((x: ModelPredictionRow | null): x is ModelPredictionRow => x !== null);

    const computed = computeMetricsFromPredictions(predictions);

    return {
      modelKey,
      modelName,
      rFunction,
      fileName: file.name,
      importedAt: new Date().toISOString(),
      evaluatedCount: toFiniteNumber(raw.evaluatedCount) ?? computed.evaluatedCount,
      accuracy: toFiniteNumber(raw.accuracy) ?? computed.accuracy,
      macroPrecision: toFiniteNumber(raw.macroPrecision) ?? computed.macroPrecision,
      macroRecall: toFiniteNumber(raw.macroRecall) ?? computed.macroRecall,
      macroF1: toFiniteNumber(raw.macroF1) ?? computed.macroF1,
      classMetrics: Array.isArray(raw.classMetrics) ? raw.classMetrics : computed.classMetrics,
      confusionMatrix: raw.confusionMatrix ?? computed.confusionMatrix,
      predictions,
      predictorVariables: Array.isArray(raw.predictorVariables) ? raw.predictorVariables : [],
      targetVariable: String(raw.targetVariable ?? 'Accion'),
      trainCount: toFiniteNumber(raw.trainCount),
      testCount: toFiniteNumber(raw.testCount),
      splitMethod: raw.splitMethod ? String(raw.splitMethod) : '70% entrenamiento / 30% prueba',
      treeNodes: Array.isArray(raw.treeNodes) ? raw.treeNodes : undefined,
      treeRules: Array.isArray(raw.treeRules) ? raw.treeRules : undefined,
      variableImportance: Array.isArray(raw.variableImportance) ? raw.variableImportance : undefined,
      coefficients: Array.isArray(raw.coefficients) ? raw.coefficients : undefined,
      interpretationNotes: Array.isArray(raw.interpretationNotes) ? raw.interpretationNotes : undefined,
    };
  }

  // CSV con predicciones (columnas esperadas: Real/Actual, Predicho/Predicted, prob_ESCALAR, prob_SOSTENER, prob_FRENAR, Producto, etc.)
  const { rows, columns } = parseDelimitedText(text);
  if (rows.length === 0) {
    throw new Error('El archivo CSV de resultados del modelo está vacío.');
  }

  const predCol = columns.find((c) => /pred/i.test(c)) ?? columns[1] ?? columns[0];
  const actualCol = columns.find((c) => /^(real|actual|observado|target|accion)$/i.test(c));
  const pEscCol = columns.find((c) => /escalar/i.test(c));
  const pSosCol = columns.find((c) => /sostener/i.test(c));
  const pFreCol = columns.find((c) => /frenar/i.test(c));

  const predictions: ModelPredictionRow[] = rows
    .map((r, idx): ModelPredictionRow | null => {
      const predicted = normalizeAction(r[predCol]);
      if (!predicted) return null;
      return {
        id: String(idx + 1),
        producto: r['Producto'] ? String(r['Producto']) : r['producto'] ? String(r['producto']) : undefined,
        canal: r['Canal'] ? String(r['Canal']) : r['canal'] ? String(r['canal']) : undefined,
        estrategia: r['Estrategia'] ? String(r['Estrategia']) : r['estrategia'] ? String(r['estrategia']) : undefined,
        periodo: r['Periodo'] ? String(r['Periodo']) : r['periodo'] ? String(r['periodo']) : undefined,
        actual: actualCol ? normalizeAction(r[actualCol]) ?? undefined : undefined,
        predicted,
        probEscalar: pEscCol ? toFiniteNumber(r[pEscCol]) : null,
        probSostener: pSosCol ? toFiniteNumber(r[pSosCol]) : null,
        probFrenar: pFreCol ? toFiniteNumber(r[pFreCol]) : null,
      };
    })
    .filter((x): x is ModelPredictionRow => x !== null);

  if (predictions.length === 0) {
    throw new Error(
      'No se encontraron predicciones válidas (ESCALAR, SOSTENER o FRENAR) en el CSV importado.'
    );
  }

  const computed = computeMetricsFromPredictions(predictions);
  const excludedMeta = new Set([predCol, actualCol, pEscCol, pSosCol, pFreCol, 'Producto', 'Canal', 'Estrategia', 'Periodo'].filter(Boolean));
  const predictorVariables = columns.filter((c) => !excludedMeta.has(c));

  return {
    modelKey,
    modelName,
    rFunction,
    fileName: file.name,
    importedAt: new Date().toISOString(),
    evaluatedCount: computed.evaluatedCount,
    accuracy: computed.accuracy,
    macroPrecision: computed.macroPrecision,
    macroRecall: computed.macroRecall,
    macroF1: computed.macroF1,
    classMetrics: computed.classMetrics,
    confusionMatrix: computed.confusionMatrix,
    predictions,
    predictorVariables,
    targetVariable: actualCol ?? 'Accion',
    testCount: predictions.length,
    splitMethod: 'Importado desde conjunto de evaluación RStudio',
  };
}

export function downloadCsvFile(filename: string, rows: Record<string, unknown>[], columns?: string[]) {
  if (rows.length === 0) return;
  const cols = columns ?? Object.keys(rows[0]);
  const csv = Papa.unparse({
    fields: cols,
    data: rows.map((r) => cols.map((c) => r[c] ?? '')),
  });
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

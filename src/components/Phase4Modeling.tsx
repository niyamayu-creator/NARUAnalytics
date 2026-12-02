import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Upload, Download, AlertCircle, CheckCircle2, ShieldAlert, GitBranch, Play, ArrowRight } from 'lucide-react';
import { ModelEvaluationResult, TreeNodeData } from '../types/analytics';
import { downloadTextFile } from '../utils/fileParsers';
import { formatNumber } from '../utils/stats';
import { RFoundationBlock } from './RFoundationBlock';

interface Phase4ModelingProps {
  treeModel: ModelEvaluationResult | null;
  logisticModel: ModelEvaluationResult | null;
  onImportModel: (modelKey: 'decision_tree' | 'multinomial_logistic', file: File) => Promise<void>;
  modelImportError: string | null;
  canRunBrowserModels: boolean;
  onRunBrowserModels: () => void;
  onAdvancePhase5: () => void;
}

const R_EXPORT_HELPER_SCRIPT = `############################################################
# SCRIPT DE EXPORTACIÓN RSTUDIO -> NARU ANALYTICS (FASE 4 Y 5)
# Modelos autorizados exclusivamente:
#   1. Árbol de Decisión (rpart::rpart)
#   2. Regresión Logística Multinomial (nnet::multinom)
############################################################

library(rpart)
library(nnet)
library(jsonlite)

# IMPORTANTE: Evitar fuga de información.
# NO incluir margen_neto del periodo objetivo ni variables que lo reconstruyan
# directamente (ej. utilidad_neta / ingresos_brutos del mismo periodo) como predictores.

# 1. Partición 70% entrenamiento / 30% prueba (o corte cronológico si es serie temporal)
# train_idx <- ...
# train_data <- base_modelo[train_idx, ]
# test_data  <- base_modelo[-train_idx, ]

# 2. Modelo 1: Árbol de Decisión
# modelo_arbol <- rpart(Accion ~ Producto + Canal + Estrategia + Inversión_Lag,
#                       data = train_data, method = "class")
# pred_arbol <- predict(modelo_arbol, newdata = test_data, type = "class")
# prob_arbol <- as.data.frame(predict(modelo_arbol, newdata = test_data, type = "prob"))

# Exportar predicciones del Árbol a CSV para importar en NARU Analytics:
# write.csv(data.frame(
#   Producto = test_data$Producto,
#   Canal = test_data$Canal,
#   Estrategia = test_data$Estrategia,
#   Periodo = test_data$Periodo,
#   Actual = test_data$Accion,
#   Predicho = pred_arbol,
#   prob_ESCALAR = prob_arbol$ESCALAR,
#   prob_SOSTENER = prob_arbol$SOSTENER,
#   prob_FRENAR = prob_arbol$FRENAR
# ), "Predicciones_Arbol_rpart.csv", row.names = FALSE)

# 3. Modelo 2: Regresión Logística Multinomial
# modelo_multinom <- multinom(Accion ~ Producto + Canal + Estrategia + Inversión_Lag,
#                             data = train_data)
# pred_multinom <- predict(modelo_multinom, newdata = test_data, type = "class")
# prob_multinom <- as.data.frame(predict(modelo_multinom, newdata = test_data, type = "probs"))
`;

const TreeDiagram: React.FC<{ nodes: TreeNodeData[] }> = ({ nodes }) => {
  if (nodes.length === 0) return null;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      {nodes.map((node) => {
        const badgeClass =
          node.predictedClass === 'ESCALAR'
            ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
            : node.predictedClass === 'SOSTENER'
              ? 'text-amber-800 bg-amber-50 border-amber-200'
              : 'text-red-800 bg-red-50 border-red-200';
        return (
          <div
            key={node.id}
            className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/70 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-slate-500">
                Nodo {node.id} {node.isLeaf ? '(Hoja)' : '(Decisión)'}
              </span>
              <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${badgeClass}`}>
                {node.predictedClass}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-900">{node.rule}</p>
            <div className="text-[11px] text-slate-600 font-mono tabular-nums space-y-0.5">
              <p>Observaciones (n): {node.n}</p>
              <p>
                P(E): {formatNumber((node.probabilities.ESCALAR ?? 0) * 100, 1)}% · P(S):{' '}
                {formatNumber((node.probabilities.SOSTENER ?? 0) * 100, 1)}% · P(F):{' '}
                {formatNumber((node.probabilities.FRENAR ?? 0) * 100, 1)}%
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const Phase4Modeling: React.FC<Phase4ModelingProps> = ({
  treeModel,
  logisticModel,
  onImportModel,
  modelImportError,
  canRunBrowserModels,
  onRunBrowserModels,
  onAdvancePhase5,
}) => {
  const [activeModelTab, setActiveModelTab] = useState<'tree' | 'logistic'>('tree');
  const neitherLoaded = !treeModel && !logisticModel;

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <p className="text-xs font-semibold text-[#0B1F3A]">Fase 4 · Modelado</p>
            <h1 className="text-2xl font-bold text-slate-900">
              Árbol de Decisión y Regresión Logística Multinomial
            </h1>
            <p className="text-sm text-slate-600">
              Por restricción metodológica del proyecto académico, se utilizan exclusivamente{' '}
              <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">rpart::rpart()</span> y{' '}
              <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">nnet::multinom()</span>. No se simulan coeficientes ni predicciones ficticias.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canRunBrowserModels}
              onClick={onRunBrowserModels}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Ejecutar modelos sobre base real
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('exportar_modelos_naru.R', R_EXPORT_HELPER_SCRIPT)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Descargar plantilla RStudio
            </button>
          </div>
        </div>

        {/* Training & Anti-leakage protocol */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70">
            <p className="text-xs font-bold text-slate-900">8.3. Esquema de entrenamiento y validación</p>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Referencia estándar: <span className="font-semibold text-slate-900">70% entrenamiento / 30% prueba</span>. Si las observaciones tienen estructura temporal, se respeta la separación cronológica definida en RStudio.
            </p>
          </div>
          <div className="border border-amber-200 rounded-lg p-4 bg-amber-50/50 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-amber-900">Prevención de fuga de información (Data Leakage)</p>
              <p className="text-xs text-amber-900/80 mt-1 leading-relaxed">
                No se utiliza el margen neto del periodo objetivo ni variables que permitan reconstruir directamente ese margen como predictores de su propia clasificación.
              </p>
            </div>
          </div>
        </div>
      </section>

      {modelImportError && (
        <div className="p-4 rounded-lg border border-red-200 bg-red-50 flex items-start gap-2.5 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{modelImportError}</span>
        </div>
      )}

      {/* Pending notice when neither model is imported */}
      {neitherLoaded && (
        <section className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center space-y-3">
          <GitBranch className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">
            Modelado pendiente. Ejecuta los modelos sobre la base cargada o importa resultados desde RStudio
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl mx-auto">
            Puedes ejecutar ambos algoritmos autorizados (<span className="font-mono">CART / rpart</span> y <span className="font-mono">Softmax / multinom</span>) directamente en el navegador sobre la partición real 70%/30%, o importar sus archivos exportados desde RStudio.
          </p>
        </section>
      )}

      {/* Import Zones for the two authorized models */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Modelo 1 · Árbol de Decisión (rpart)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Importa CSV de predicciones/probabilidades o JSON estructurado de rpart.
              </p>
            </div>
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-md whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              {treeModel ? 'Reemplazar' : 'Importar rpart'}
              <input
                type="file"
                accept=".csv,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportModel('decision_tree', f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {treeModel ? (
            <div className="flex items-center gap-2 text-xs text-emerald-800 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Importado: {treeModel.fileName} ({treeModel.evaluatedCount} obs.)</span>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Estado: Pendiente de importar desde RStudio</p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Modelo 2 · Regresión Logística Multinomial (multinom)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Importa CSV de predicciones/probabilidades o JSON con coeficientes y Odds Ratios.
              </p>
            </div>
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-md whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              {logisticModel ? 'Reemplazar' : 'Importar multinom'}
              <input
                type="file"
                accept=".csv,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportModel('multinomial_logistic', f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {logisticModel ? (
            <div className="flex items-center gap-2 text-xs text-emerald-800 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Importado: {logisticModel.fileName} ({logisticModel.evaluatedCount} obs.)</span>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Estado: Pendiente de importar desde RStudio</p>
          )}
        </div>
      </section>

      {/* Model Detail Tabs */}
      {(treeModel || logisticModel) && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setActiveModelTab('tree')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
                activeModelTab === 'tree' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              8.1. Árbol de Decisión (rpart)
            </button>
            <button
              type="button"
              onClick={() => setActiveModelTab('logistic')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
                activeModelTab === 'logistic' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              8.2. Regresión Logística Multinomial (multinom)
            </button>
          </div>

          {activeModelTab === 'tree' ? (
            !treeModel ? (
              <p className="text-sm text-slate-500">
                Modelado pendiente para Árbol de Decisión (rpart). Importa los resultados desde RStudio.
              </p>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="border border-slate-200 rounded-lg p-3">
                    <p className="text-slate-500">Variable objetivo</p>
                    <p className="font-bold text-slate-900 mt-1">{treeModel.targetVariable}</p>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3">
                    <p className="text-slate-500">Predictores</p>
                    <p className="font-bold text-slate-900 mt-1">
                      {treeModel.predictorVariables.length > 0
                        ? treeModel.predictorVariables.join(', ')
                        : 'Definidos en RStudio'}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3">
                    <p className="text-slate-500">Entrenamiento / Prueba</p>
                    <p className="font-bold tabular-nums text-slate-900 mt-1">
                      {treeModel.trainCount ?? '70%'} / {treeModel.testCount ?? treeModel.evaluatedCount}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3">
                    <p className="text-slate-500">Origen</p>
                    <p className="font-bold text-emerald-800 mt-1">{treeModel.fileName}</p>
                  </div>
                </div>

                {treeModel.treeNodes && treeModel.treeNodes.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">Estructura de nodos del árbol</h3>
                    <TreeDiagram nodes={treeModel.treeNodes} />
                  </div>
                )}

                {treeModel.treeRules && treeModel.treeRules.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">Reglas de clasificación (rpart)</h3>
                    <ul className="space-y-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg p-4">
                      {treeModel.treeRules.map((rule, i) => (
                        <li key={i} className="text-slate-800">{rule}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {treeModel.variableImportance && treeModel.variableImportance.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">Importancia de variables</h3>
                    <div className="h-56 border border-slate-200 rounded-lg p-3">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={treeModel.variableImportance} layout="vertical" margin={{ left: 40, right: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis type="number" tick={{ fontSize: 10 }} />
                          <YAxis type="category" dataKey="variable" tick={{ fontSize: 11 }} width={120} />
                          <Tooltip />
                          <Bar dataKey="importance" name="Importancia" fill="#0B1F3A" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {treeModel.predictions.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">Predicciones y probabilidades por categoría</h3>
                    <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-72 overflow-y-auto">
                      <table className="min-w-full text-xs tabular-nums">
                        <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                          <tr>
                            <th className="px-3 py-2 text-left font-semibold text-slate-700">Producto</th>
                            <th className="px-3 py-2 text-left font-semibold text-slate-700">Estrategia</th>
                            <th className="px-3 py-2 text-left font-semibold text-slate-700">Real</th>
                            <th className="px-3 py-2 text-left font-semibold text-slate-700">Predicho</th>
                            <th className="px-3 py-2 text-right font-semibold text-slate-700">P(ESCALAR)</th>
                            <th className="px-3 py-2 text-right font-semibold text-slate-700">P(SOSTENER)</th>
                            <th className="px-3 py-2 text-right font-semibold text-slate-700">P(FRENAR)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {treeModel.predictions.map((p) => (
                            <tr key={p.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2 text-slate-900">{p.producto ?? p.id}</td>
                              <td className="px-3 py-2 text-slate-700">{p.estrategia ?? '—'}</td>
                              <td className="px-3 py-2 text-slate-700">{p.actual ?? '—'}</td>
                              <td className="px-3 py-2 font-semibold text-slate-900">{p.predicted}</td>
                              <td className="px-3 py-2 text-right">{p.probEscalar !== null ? formatNumber(p.probEscalar, 3) : '—'}</td>
                              <td className="px-3 py-2 text-right">{p.probSostener !== null ? formatNumber(p.probSostener, 3) : '—'}</td>
                              <td className="px-3 py-2 text-right">{p.probFrenar !== null ? formatNumber(p.probFrenar, 3) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )
          ) : !logisticModel ? (
            <p className="text-sm text-slate-500">
              Modelado pendiente para Regresión Logística Multinomial (multinom). Importa los resultados desde RStudio.
            </p>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="border border-slate-200 rounded-lg p-3">
                  <p className="text-slate-500">Variable objetivo</p>
                  <p className="font-bold text-slate-900 mt-1">{logisticModel.targetVariable}</p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <p className="text-slate-500">Predictores</p>
                  <p className="font-bold text-slate-900 mt-1">
                    {logisticModel.predictorVariables.length > 0
                      ? logisticModel.predictorVariables.join(', ')
                      : 'Definidos en RStudio'}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <p className="text-slate-500">Observaciones evaluadas</p>
                  <p className="font-bold tabular-nums text-slate-900 mt-1">{logisticModel.evaluatedCount}</p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <p className="text-slate-500">Origen</p>
                  <p className="font-bold text-emerald-800 mt-1">{logisticModel.fileName}</p>
                </div>
              </div>

              {logisticModel.coefficients && logisticModel.coefficients.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">Coeficientes y Odds Ratios — exp(β)</h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="min-w-full text-xs tabular-nums">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold text-slate-700">Categoría</th>
                          <th className="px-3 py-2 text-left font-semibold text-slate-700">Término / Predictor</th>
                          <th className="px-3 py-2 text-right font-semibold text-slate-700">Coeficiente (β)</th>
                          <th className="px-3 py-2 text-right font-semibold text-slate-700">Odds Ratio exp(β)</th>
                          <th className="px-3 py-2 text-right font-semibold text-slate-700">Valor p</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {logisticModel.coefficients.map((c, idx) => (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-semibold text-slate-900">{c.category}</td>
                            <td className="px-3 py-2 font-mono text-slate-700">{c.term}</td>
                            <td className="px-3 py-2 text-right">{formatNumber(c.estimate, 4)}</td>
                            <td className="px-3 py-2 text-right font-semibold">
                              {c.oddsRatio !== undefined && c.oddsRatio !== null
                                ? formatNumber(c.oddsRatio, 4)
                                : formatNumber(Math.exp(c.estimate), 4)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {c.pValue !== undefined && c.pValue !== null ? formatNumber(c.pValue, 4) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {logisticModel.predictions.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Probabilidades estimadas y clasificación por categoría
                  </h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-72 overflow-y-auto">
                    <table className="min-w-full text-xs tabular-nums">
                      <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold text-slate-700">Producto</th>
                          <th className="px-3 py-2 text-left font-semibold text-slate-700">Estrategia</th>
                          <th className="px-3 py-2 text-left font-semibold text-slate-700">Real</th>
                          <th className="px-3 py-2 text-left font-semibold text-slate-700">Predicho</th>
                          <th className="px-3 py-2 text-right font-semibold text-slate-700">ESCALAR</th>
                          <th className="px-3 py-2 text-right font-semibold text-slate-700">SOSTENER</th>
                          <th className="px-3 py-2 text-right font-semibold text-slate-700">FRENAR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {logisticModel.predictions.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2 text-slate-900">{p.producto ?? p.id}</td>
                            <td className="px-3 py-2 text-slate-700">{p.estrategia ?? '—'}</td>
                            <td className="px-3 py-2 text-slate-700">{p.actual ?? '—'}</td>
                            <td className="px-3 py-2 font-semibold text-slate-900">{p.predicted}</td>
                            <td className="px-3 py-2 text-right">{p.probEscalar !== null ? formatNumber(p.probEscalar, 3) : '—'}</td>
                            <td className="px-3 py-2 text-right">{p.probSostener !== null ? formatNumber(p.probSostener, 3) : '—'}</td>
                            <td className="px-3 py-2 text-right">{p.probFrenar !== null ? formatNumber(p.probFrenar, 3) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {logisticModel.interpretationNotes && logisticModel.interpretationNotes.length > 0 && (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <p className="text-xs font-bold text-slate-900">Interpretación empresarial</p>
                  {logisticModel.interpretationNotes.map((note, idx) => (
                    <p key={idx} className="text-xs text-slate-700">{note}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <RFoundationBlock
        title="Modelado supervisado autorizado en RStudio"
        rFunctions="rpart::rpart(), nnet::multinom()"
        originNote="Ejecución local en navegador sobre partición 70%/30% real o importación directa desde RStudio"
        code={`# Modelo 1: Árbol de Decisión
library(rpart)
modelo_arbol <- rpart(Accion ~ ., data = train_data, method = "class")

# Modelo 2: Regresión Logística Multinomial
library(nnet)
modelo_multinom <- multinom(Accion ~ ., data = train_data)`}
      />

      {/* Next Phase Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900">
            Cierre de Fase 4 · Modelado
          </h3>
          <p className="text-xs text-slate-600">
            {treeModel && logisticModel
              ? `Árbol de Decisión (${treeModel.evaluatedCount} obs. prueba) y Regresión Multinomial (${logisticModel.evaluatedCount} obs. prueba) ejecutados. Continúa a la Fase 5 · Evaluación.`
              : 'Ejecuta o importa al menos un modelo autorizado para avanzar a la evaluación.'}
          </p>
        </div>
        <button
          type="button"
          disabled={!treeModel && !logisticModel}
          onClick={onAdvancePhase5}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <span>Confirmar modelado y avanzar a Fase 5</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
};

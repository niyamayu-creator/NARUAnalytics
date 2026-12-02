import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { AlertTriangle, Download, Target, CheckCircle2, ArrowRight } from 'lucide-react';
import {
  DecisionAction,
  DecisionMatrixRow,
  ExpertSignOff,
  ModelEvaluationResult,
} from '../types/analytics';
import { downloadCsvFile } from '../utils/fileParsers';
import { formatCurrencyUSD, formatNumber } from '../utils/stats';
import { RFoundationBlock } from './RFoundationBlock';

interface Phase5EvaluationProps {
  treeModel: ModelEvaluationResult | null;
  logisticModel: ModelEvaluationResult | null;
  decisionRows: DecisionMatrixRow[];
  expertSignOff: ExpertSignOff;
  onAdvancePhase6: () => void;
}

const LABELS: DecisionAction[] = ['ESCALAR', 'SOSTENER', 'FRENAR'];

const ConfusionMatrixTable: React.FC<{ model: ModelEvaluationResult }> = ({ model }) => {
  const cm = model.confusionMatrix;
  if (!cm) {
    return (
      <p className="text-xs text-slate-500 py-4">
        No se importó columna de valor real (Actual) para construir la matriz de confusión.
      </p>
    );
  }

  const criticalEscalarAsFrenar = cm.matrix.ESCALAR?.FRENAR ?? 0;
  const criticalFrenarAsEscalar = cm.matrix.FRENAR?.ESCALAR ?? 0;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="min-w-full text-xs tabular-nums">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-3 py-2 text-left font-semibold text-slate-700">Real \ Predicho</th>
              {LABELS.map((pred) => (
                <th key={pred} className="px-3 py-2 text-right font-semibold text-slate-700">
                  {pred}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {LABELS.map((actual) => (
              <tr key={actual}>
                <td className="px-3 py-2 font-semibold text-slate-900">{actual}</td>
                {LABELS.map((pred) => {
                  const val = cm.matrix[actual]?.[pred] ?? 0;
                  const isDiag = actual === pred;
                  const isCritical =
                    (actual === 'ESCALAR' && pred === 'FRENAR') ||
                    (actual === 'FRENAR' && pred === 'ESCALAR');
                  return (
                    <td
                      key={pred}
                      className={`px-3 py-2 text-right font-mono ${
                        isDiag
                          ? 'bg-emerald-50 text-emerald-900 font-bold'
                          : isCritical && val > 0
                            ? 'bg-red-50 text-red-800 font-bold'
                            : 'text-slate-700'
                      }`}
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-700">
        Errores críticos ESCALAR ↔ FRENAR:{' '}
        <span className="font-semibold text-slate-900">
          {criticalEscalarAsFrenar + criticalFrenarAsEscalar}
        </span>{' '}
        ({criticalFrenarAsEscalar} veces predijo ESCALAR cuando era FRENAR ·{' '}
        {criticalEscalarAsFrenar} veces predijo FRENAR cuando era ESCALAR).
      </div>
    </div>
  );
};

export const Phase5Evaluation: React.FC<Phase5EvaluationProps> = ({
  treeModel,
  logisticModel,
  decisionRows,
  expertSignOff,
  onAdvancePhase6,
}) => {
  const hasModels = Boolean(treeModel || logisticModel);

  const comparisonData = [
    {
      metric: 'Accuracy (%)',
      ArbolDecision: treeModel?.accuracy ?? null,
      RegresionMultinomial: logisticModel?.accuracy ?? null,
    },
    {
      metric: 'Precision (%)',
      ArbolDecision: treeModel?.macroPrecision ?? null,
      RegresionMultinomial: logisticModel?.macroPrecision ?? null,
    },
    {
      metric: 'Recall (%)',
      ArbolDecision: treeModel?.macroRecall ?? null,
      RegresionMultinomial: logisticModel?.macroRecall ?? null,
    },
    {
      metric: 'F1-Score (%)',
      ArbolDecision: treeModel?.macroF1 ?? null,
      RegresionMultinomial: logisticModel?.macroF1 ?? null,
    },
  ];

  // Derivar respuestas ejecutivas desde datos históricos reales de Fase 3
  const rowsEscalar = decisionRows.filter((r) => r.accion === 'ESCALAR');
  const rowsSostener = decisionRows.filter((r) => r.accion === 'SOSTENER');
  const rowsFrenar = decisionRows.filter((r) => r.accion === 'FRENAR');

  const topProduct = [...decisionRows].sort(
    (a, b) => (b.utilidadNeta ?? b.ingresosBrutos ?? 0) - (a.utilidadNeta ?? a.ingresosBrutos ?? 0)
  )[0];

  const handleExportFinal = () => {
    downloadCsvFile(
      'NARU_Evaluacion_Final_Decisiones.csv',
      decisionRows.map((r) => ({
        Producto: r.producto,
        Canal: r.canal,
        Estrategia: r.estrategia,
        Periodo: r.periodo,
        Ventas: r.ventasCount,
        Ingresos_Brutos_USD: r.ingresosBrutos !== null ? r.ingresosBrutos.toFixed(2) : 'Datos insuficientes',
        Utilidad_Neta_USD: r.utilidadNeta !== null ? r.utilidadNeta.toFixed(2) : 'Datos insuficientes',
        Margen_Neto_Pct: r.margenNeto !== null ? r.margenNeto.toFixed(2) : 'Datos insuficientes',
        Nivel_1_Clasificacion_Historica: r.accion,
        Nivel_2_Prediccion_ML_Arbol:
          treeModel?.predictions.find((p) => p.producto === r.producto)?.predicted ?? 'Pendiente RStudio',
        Nivel_2_Prediccion_ML_Multinom:
          logisticModel?.predictions.find((p) => p.producto === r.producto)?.predicted ?? 'Pendiente RStudio',
        Nivel_3_Validacion_Experto: expertSignOff.decisionStatus,
      }))
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#0B1F3A]">Fase 5 · Evaluación</p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              Comparación de modelos y matriz final de decisiones
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Evaluación de desempeño real frente a la meta académica referencial de Accuracy del 80%, análisis de errores críticos y recomendaciones empresariales.
            </p>
          </div>
          <div className="border border-slate-200 bg-slate-50 rounded-lg px-4 py-2.5 shrink-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Target className="w-4 h-4 text-[#0B1F3A]" />
              <span>Meta referencial del proyecto: Accuracy ≥ 80%</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Referencia académica; nunca se reporta como resultado logrado sin evaluación real.
            </p>
          </div>
        </div>
      </section>

      {/* Model Comparison Dashboard */}
      {!hasModels ? (
        <section className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center space-y-2">
          <AlertTriangle className="w-9 h-9 text-amber-600 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">
            Evaluación de modelos pendiente
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl mx-auto">
            Importa en la Fase 4 los archivos de evaluación generados en RStudio para el Árbol de Decisión (rpart) y la Regresión Logística Multinomial (multinom) para visualizar Accuracy, Precision, Recall, F1-score y Matrices de Confusión reales.
          </p>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Comparación de desempeño real</h2>
              <p className="text-xs text-slate-500">
                La selección del modelo no se automatiza solo por Accuracy; se pondera el Recall por categoría, interpretabilidad de reglas y costo empresarial de confundir ESCALAR con FRENAR.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[treeModel, logisticModel].map((m, idx) => (
              <div key={idx} className="border border-slate-200 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    {idx === 0 ? 'Árbol de Decisión (rpart)' : 'Regresión Logística Multinomial (multinom)'}
                  </p>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {m ? `n = ${m.evaluatedCount} obs.` : 'Pendiente'}
                  </span>
                </div>
                {m ? (
                  <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                    <div className="p-2 bg-slate-50 rounded border border-slate-200">
                      <p className="text-[10px] text-slate-500">Accuracy</p>
                      <p className="text-sm font-bold text-slate-900">
                        {m.accuracy !== null ? `${formatNumber(m.accuracy)}%` : 'N/A'}
                      </p>
                    </div>
                    <div className="p-2 bg-slate-50 rounded border border-slate-200">
                      <p className="text-[10px] text-slate-500">Precision</p>
                      <p className="text-sm font-bold text-slate-900">
                        {m.macroPrecision !== null ? `${formatNumber(m.macroPrecision)}%` : 'N/A'}
                      </p>
                    </div>
                    <div className="p-2 bg-slate-50 rounded border border-slate-200">
                      <p className="text-[10px] text-slate-500">Recall</p>
                      <p className="text-sm font-bold text-slate-900">
                        {m.macroRecall !== null ? `${formatNumber(m.macroRecall)}%` : 'N/A'}
                      </p>
                    </div>
                    <div className="p-2 bg-slate-50 rounded border border-slate-200">
                      <p className="text-[10px] text-slate-500">F1-score</p>
                      <p className="text-sm font-bold text-slate-900">
                        {m.macroF1 !== null ? `${formatNumber(m.macroF1)}%` : 'N/A'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Modelo pendiente de importar desde RStudio.</p>
                )}
              </div>
            ))}
          </div>

          {/* Bar chart comparison */}
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-semibold text-slate-800 mb-3">
              Comparativa de métricas (%) vs Meta referencial (80%)
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 12, right: 20, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <ReferenceLine y={80} stroke="#b91c1c" strokeDasharray="4 4" label={{ value: 'Meta 80%', position: 'right', fontSize: 10, fill: '#b91c1c' }} />
                  <Bar dataKey="ArbolDecision" name="Árbol de Decisión (rpart)" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="RegresionMultinomial" name="Regresión Logística (multinom)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Per-category metrics & Confusion Matrices */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {treeModel && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Matriz de confusión · Árbol de Decisión</h3>
                <ConfusionMatrixTable model={treeModel} />
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="min-w-full text-xs tabular-nums">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Categoría</th>
                        <th className="px-3 py-2 text-right font-semibold">Precision</th>
                        <th className="px-3 py-2 text-right font-semibold">Recall</th>
                        <th className="px-3 py-2 text-right font-semibold">F1</th>
                        <th className="px-3 py-2 text-right font-semibold">Soporte</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {treeModel.classMetrics.map((c) => (
                        <tr key={c.category}>
                          <td className="px-3 py-2 font-semibold">{c.category}</td>
                          <td className="px-3 py-2 text-right">{c.precision !== null ? `${formatNumber(c.precision)}%` : 'N/A'}</td>
                          <td className="px-3 py-2 text-right">{c.recall !== null ? `${formatNumber(c.recall)}%` : 'N/A'}</td>
                          <td className="px-3 py-2 text-right">{c.f1 !== null ? `${formatNumber(c.f1)}%` : 'N/A'}</td>
                          <td className="px-3 py-2 text-right">{c.support}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {logisticModel && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Matriz de confusión · Regresión Logística Multinomial
                </h3>
                <ConfusionMatrixTable model={logisticModel} />
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="min-w-full text-xs tabular-nums">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Categoría</th>
                        <th className="px-3 py-2 text-right font-semibold">Precision</th>
                        <th className="px-3 py-2 text-right font-semibold">Recall</th>
                        <th className="px-3 py-2 text-right font-semibold">F1</th>
                        <th className="px-3 py-2 text-right font-semibold">Soporte</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logisticModel.classMetrics.map((c) => (
                        <tr key={c.category}>
                          <td className="px-3 py-2 font-semibold">{c.category}</td>
                          <td className="px-3 py-2 text-right">{c.precision !== null ? `${formatNumber(c.precision)}%` : 'N/A'}</td>
                          <td className="px-3 py-2 text-right">{c.recall !== null ? `${formatNumber(c.recall)}%` : 'N/A'}</td>
                          <td className="px-3 py-2 text-right">{c.f1 !== null ? `${formatNumber(c.f1)}%` : 'N/A'}</td>
                          <td className="px-3 py-2 text-right">{c.support}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Three-layer separation + 5 executive questions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Diferenciación metodológica y recomendaciones empresariales
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Separación explícita entre clasificación histórica por reglas de negocio, predicción estadística futura y validación humana final.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
            <p className="font-bold text-slate-900">1. Clasificación histórica (Fase 3)</p>
            <p className="text-slate-600 mt-1 leading-relaxed">
              Calculada determinísticamente mediante umbrales de margen neto (&lt;15%, 15–30%, &gt;30%) sobre los registros históricos cargados.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
            <p className="font-bold text-slate-900">2. Predicción futura por ML (Fase 4/5)</p>
            <p className="text-slate-600 mt-1 leading-relaxed">
              {hasModels
                ? 'Modelos rpart y multinom importados desde RStudio para estimar probabilidad de clasificación en el próximo ciclo.'
                : 'Pendiente de ejecución en RStudio sin fuga de datos.'}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
            <p className="font-bold text-slate-900">3. Recomendación validada (Fase 6)</p>
            <p className="text-slate-600 mt-1 leading-relaxed">
              Estado de revisión del experto: <span className="font-semibold text-slate-900">{expertSignOff.decisionStatus}</span>. El modelo recomienda; el responsable del negocio decide.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="font-bold text-slate-900">¿Qué producto conviene impulsar?</p>
            <p className="text-slate-600 mt-1.5">
              {topProduct
                ? `${topProduct.producto} (${topProduct.ventasCount} ventas · ${
                    topProduct.ingresosBrutos !== null ? formatCurrencyUSD(topProduct.ingresosBrutos) : 'Datos insuficientes'
                  })`
                : 'Datos insuficientes'}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="font-bold text-emerald-800">¿Qué estrategia debería escalarse?</p>
            <p className="text-slate-600 mt-1.5">
              {rowsEscalar.length > 0
                ? rowsEscalar
                    .slice(0, 3)
                    .map((r) => `${r.producto} (${r.canal} · ${formatNumber(r.margenNeto)}%)`)
                    .join(' | ')
                : decisionRows.length > 0
                  ? 'Ninguna combinación supera el umbral de escalamiento con los datos actuales.'
                  : 'Datos insuficientes'}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="font-bold text-amber-800">¿Qué combinación debe sostenerse?</p>
            <p className="text-slate-600 mt-1.5">
              {rowsSostener.length > 0
                ? rowsSostener
                    .slice(0, 3)
                    .map((r) => `${r.producto} (${r.canal} · ${formatNumber(r.margenNeto)}%)`)
                    .join(' | ')
                : decisionRows.length > 0
                  ? 'Sin combinaciones en rango SOSTENER.'
                  : 'Datos insuficientes'}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="font-bold text-red-800">¿Qué combinación debería frenarse?</p>
            <p className="text-slate-600 mt-1.5">
              {rowsFrenar.length > 0
                ? rowsFrenar
                    .slice(0, 3)
                    .map((r) => `${r.producto} (${r.canal} · ${formatNumber(r.margenNeto)}%)`)
                    .join(' | ')
                : decisionRows.length > 0
                  ? 'Ninguna combinación por debajo del umbral FRENAR.'
                  : 'Datos insuficientes'}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="font-bold text-slate-900">¿Inversión con rentabilidad insuficiente?</p>
            <p className="text-slate-600 mt-1.5">
              {rowsFrenar.length > 0
                ? `${rowsFrenar.length} combinaciones presentan margen inferior al umbral mínimo.`
                : decisionRows.length > 0
                  ? 'Revisar campañas de prospección/leads no atribuidas directamente a compras.'
                  : 'Datos insuficientes'}
            </p>
          </div>
        </div>
      </section>

      {/* Final Decision Matrix + CSV export */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Matriz final de decisiones</h2>
            <p className="text-xs text-slate-500">
              Consolidado de clasificación histórica, predicción de modelos (si está disponible) y validación del experto.
            </p>
          </div>
          {decisionRows.length > 0 && (
            <button
              type="button"
              onClick={handleExportFinal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Exportar matriz final CSV
            </button>
          )}
        </div>

        {decisionRows.length === 0 ? (
          <p className="text-sm text-slate-500">
            Datos insuficientes: completa la Fase 3 para poblar la matriz final de decisiones.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="min-w-full text-xs tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Producto</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Canal</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Estrategia</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Periodo</th>
                  <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Margen neto</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-slate-700">1. Histórica (Umbral)</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-slate-700">2. Predicción ML</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-slate-700">3. Experto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {decisionRows.map((row) => {
                  const mlMatch =
                    treeModel?.predictions.find((p) => p.producto === row.producto)?.predicted ??
                    logisticModel?.predictions.find((p) => p.producto === row.producto)?.predicted ??
                    'Pendiente RStudio';
                  return (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-semibold text-slate-900">{row.producto}</td>
                      <td className="px-3 py-2 text-slate-700">{row.canal}</td>
                      <td className="px-3 py-2 text-slate-700">{row.estrategia}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">{row.periodo}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {row.margenNeto !== null ? `${formatNumber(row.margenNeto)}%` : 'Datos insuficientes'}
                      </td>
                      <td className="px-3 py-2 font-semibold">{row.accion}</td>
                      <td className="px-3 py-2 text-slate-600">{mlMatch}</td>
                      <td className="px-3 py-2 inline-flex items-center gap-1 text-slate-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>{expertSignOff.decisionStatus}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <RFoundationBlock
        title="Evaluación con matriz de confusión y métricas"
        rFunctions="table(Real, Predicho), caret::confusionMatrix()"
        originNote="Métricas calculadas sobre el conjunto de prueba real (30%)"
        code={`# Evaluación en RStudio sobre conjunto de prueba (30% o corte temporal)
cm_arbol <- table(Real = test_data$Accion, Predicho = pred_arbol)
accuracy_arbol <- sum(diag(cm_arbol)) / sum(cm_arbol)

cm_multinom <- table(Real = test_data$Accion, Predicho = pred_multinom)
accuracy_multinom <- sum(diag(cm_multinom)) / sum(cm_multinom)`}
      />

      {/* Next Phase Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900">
            Cierre de Fase 5 · Evaluación
          </h3>
          <p className="text-xs text-slate-600">
            Métricas, matriz de confusión y recomendaciones consolidadas. Continúa a Fase 6 para validar el cumplimiento y la aprobación del experto.
          </p>
        </div>
        <button
          type="button"
          disabled={decisionRows.length === 0 && !hasModels}
          onClick={onAdvancePhase6}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <span>Confirmar evaluación y avanzar a Fase 6</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
};

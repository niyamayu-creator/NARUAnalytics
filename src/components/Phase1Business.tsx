import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Upload,
  TrendingUp,
  PauseCircle,
  OctagonAlert,
  Info,
} from 'lucide-react';
import { DatasetKey, ParsedDataset } from '../types/analytics';
import { GlobalKPIResult } from '../utils/financialPrep';
import { formatCurrencyUSD, formatNumber } from '../utils/stats';
import { RFoundationBlock } from './RFoundationBlock';

interface Phase1BusinessProps {
  datasets: Record<DatasetKey, ParsedDataset | null>;
  kpis: GlobalKPIResult;
  onOpenUploadDrawer: () => void;
  onNavigatePhase2: () => void;
}

const FLOW_STEPS = [
  { title: 'Fuentes de datos', desc: 'Publicidad, Costos y Ventas' },
  { title: 'Análisis estadístico', desc: 'Descriptivos, cuantiles y correlación' },
  { title: 'Rentabilidad', desc: 'Utilidad neta y margen real' },
  { title: 'Modelado', desc: 'Árbol rpart y Regresión multinom' },
  { title: 'Evaluación', desc: 'Métricas, riesgo y matriz de confusión' },
  { title: 'Decisión empresarial', desc: 'Escalar, Sostener o Frenar' },
];

export const Phase1Business: React.FC<Phase1BusinessProps> = ({
  datasets,
  kpis,
  onOpenUploadDrawer,
  onNavigatePhase2,
}) => {
  const missingDataLabel = 'Datos insuficientes';

  const kpiCards = [
    {
      label: 'Ingresos brutos',
      value: kpis.ingresosBrutos !== null ? formatCurrencyUSD(kpis.ingresosBrutos) : missingDataLabel,
      note: kpis.ingresosBrutos !== null ? 'Facturación total convertida a USD' : 'Requiere base de Ventas',
    },
    {
      label: 'Ingresos netos',
      value: kpis.ingresosNetos !== null ? formatCurrencyUSD(kpis.ingresosNetos) : missingDataLabel,
      note: kpis.ingresosNetos !== null ? 'Ingresos brutos menos reembolsos' : 'Requiere base de Ventas',
    },
    {
      label: 'Utilidad neta',
      value: kpis.utilidadNeta !== null ? formatCurrencyUSD(kpis.utilidadNeta) : missingDataLabel,
      note:
        kpis.utilidadNeta === null
          ? 'Requiere Ventas y estructura de costos'
          : kpis.isPartialProfitability
            ? `Rentabilidad parcial (faltan: ${kpis.missingComponents.join(', ')})`
            : 'Rentabilidad neta real descontando todos los costos',
      isPartial: kpis.utilidadNeta !== null && kpis.isPartialProfitability,
    },
    {
      label: 'Margen neto',
      value: kpis.margenNeto !== null ? `${formatNumber(kpis.margenNeto)}%` : missingDataLabel,
      note:
        kpis.margenNeto === null
          ? 'Requiere utilidad e ingresos brutos'
          : kpis.isPartialProfitability
            ? 'Margen parcial (estructura incompleta)'
            : 'Utilidad neta / Ingresos brutos × 100',
      isPartial: kpis.margenNeto !== null && kpis.isPartialProfitability,
    },
    {
      label: 'Inversión publicitaria',
      value:
        kpis.inversionPublicitaria !== null
          ? formatCurrencyUSD(kpis.inversionPublicitaria)
          : missingDataLabel,
      note:
        kpis.inversionPublicitaria !== null
          ? 'Monto gastado en pauta (Meta Ads)'
          : 'Requiere base de Publicidad',
    },
    {
      label: 'ROAS',
      value: kpis.roas !== null ? `${formatNumber(kpis.roas)}x` : missingDataLabel,
      note:
        kpis.roas !== null
          ? 'Retorno sobre inversión publicitaria'
          : 'Requiere Publicidad e ingresos atribuidos',
    },
    {
      label: 'ROI',
      value: kpis.roi !== null ? `${formatNumber(kpis.roi)}%` : missingDataLabel,
      note:
        kpis.roi === null
          ? 'Requiere utilidad neta y costos totales'
          : kpis.isPartialProfitability
            ? 'ROI parcial (costos incompletos)'
            : 'Utilidad neta / Costos totales × 100',
      isPartial: kpis.roi !== null && kpis.isPartialProfitability,
    },
    {
      label: 'Número de ventas',
      value: kpis.numeroVentas !== null ? String(kpis.numeroVentas) : missingDataLabel,
      note: kpis.numeroVentas !== null ? 'Transacciones registradas en periodo' : 'Requiere base de Ventas',
    },
    {
      label: 'Ticket promedio',
      value: kpis.ticketPromedio !== null ? formatCurrencyUSD(kpis.ticketPromedio) : missingDataLabel,
      note: kpis.ticketPromedio !== null ? 'Ingresos brutos / Número de ventas' : 'Requiere base de Ventas',
    },
    {
      label: 'Tasa de reembolso',
      value: kpis.tasaReembolso !== null ? `${formatNumber(kpis.tasaReembolso)}%` : missingDataLabel,
      note: kpis.tasaReembolso !== null ? 'Ventas reembolsadas / Ventas totales' : 'Requiere base de Ventas',
    },
  ];

  const sourceList: Array<{ key: DatasetKey; name: string; expected: string }> = [
    {
      key: 'publicidad',
      name: 'Publicidad digital (Meta Ads)',
      expected: 'Informe-lanzamiento 01 natalia-abr-1-2026-al-abr-30-2026.csv',
    },
    {
      key: 'costos',
      name: 'Costos operativos prorrateados (Excel)',
      expected: 'Naru_Costos_Operativos_Prorrateo.xlsx',
    },
    {
      key: 'ventas',
      name: 'Histórico transaccional de ventas',
      expected: 'sales_history_20261126150507_3EAF340A1466252454344700353.csv',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero / Business Question Anchor */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-[#0B1F3A] tracking-wide">
              Fase 1 · Entendimiento del negocio
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight [text-wrap:balance]">
              ¿Qué combinación de producto y estrategia de venta debería impulsar —y cuál frenar— un infoproductor en escala para maximizar su rentabilidad real en el próximo ciclo de negocio?
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Este sistema demuestra la implementación académica y empresarial de la metodología CRISP-DM orientada a decisiones basadas en datos, priorizando la rentabilidad neta real sobre métricas de vanidad como la facturación bruta o el ROAS aislado.
            </p>
          </div>
          <div className="flex flex-wrap lg:flex-col gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenUploadDrawer}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-lg transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Cargar archivos del proyecto
            </button>
            <button
              type="button"
              onClick={onNavigatePhase2}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Ir a Fase 2 · Exploración
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* KPI Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Indicadores clave de negocio (KPI)</h2>
            <p className="text-xs text-slate-500">
              Calculados exclusivamente a partir de las bases cargadas. Si faltan componentes, se indica explícitamente.
            </p>
          </div>
          {kpis.utilidadNeta !== null && kpis.isPartialProfitability && (
            <div className="inline-flex items-center gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-md">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Rentabilidad parcial activa: faltan {kpis.missingComponents.join(', ')}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {kpiCards.map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p
                  className={`mt-2 font-bold tabular-nums tracking-tight ${
                    kpi.value === missingDataLabel
                      ? 'text-sm text-slate-400 font-medium'
                      : 'text-xl text-slate-900'
                  }`}
                >
                  {kpi.value}
                </p>
              </div>
              <p
                className={`mt-2 text-[11px] leading-snug ${
                  kpi.isPartial ? 'text-amber-700 font-medium' : 'text-slate-500'
                }`}
              >
                {kpi.note}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Visual Flow & Final Decisions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Flujo analítico de decisión empresarial</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Arquitectura metodológica desde el dato transaccional hasta la decisión estratégica del próximo ciclo.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {FLOW_STEPS.map((step, index) => (
            <div
              key={step.title}
              className="relative border border-slate-200 rounded-lg p-3.5 bg-slate-50/70 flex flex-col justify-between"
            >
              <div>
                <span className="text-[11px] font-mono text-slate-400">0{index + 1}</span>
                <p className="text-xs font-bold text-slate-900 mt-0.5">{step.title}</p>
                <p className="text-[11px] text-slate-600 mt-1 leading-snug">{step.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-100">
          <p className="text-xs font-semibold text-slate-700 mb-3">
            Categorías de decisión final del negocio (criterio propuesto sobre margen neto):
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="border border-emerald-200 bg-emerald-50/60 rounded-lg p-4">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                <TrendingUp className="w-4 h-4" />
                <span>ESCALAR (Margen &gt; 30%)</span>
              </div>
              <p className="text-xs text-emerald-900/80 mt-1.5 leading-relaxed">
                Combinaciones de producto, canal y estrategia con alta rentabilidad neta real; candidatas a incrementar presupuesto publicitario.
              </p>
            </div>

            <div className="border border-amber-200 bg-amber-50/60 rounded-lg p-4">
              <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
                <PauseCircle className="w-4 h-4" />
                <span>SOSTENER (Margen 15% – 30%)</span>
              </div>
              <p className="text-xs text-amber-900/80 mt-1.5 leading-relaxed">
                Operaciones rentables dentro del rango operativo esperado; requieren optimización de costos o conversión antes de escalar.
              </p>
            </div>

            <div className="border border-red-200 bg-red-50/60 rounded-lg p-4">
              <div className="flex items-center gap-2 text-red-800 font-bold text-sm">
                <OctagonAlert className="w-4 h-4" />
                <span>FRENAR (Margen &lt; 15%)</span>
              </div>
              <p className="text-xs text-red-900/80 mt-1.5 leading-relaxed">
                Combinaciones donde comisiones, pauta, impuestos o costos prorrateados erosionan la utilidad; requieren freno o reestructuración.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Academic CRISP-DM Business Understanding Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">Contexto del negocio de infoproductores</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              En el ecosistema de productos digitales (programas principales, order bumps y lanzamientos en Hotmart con pauta en Meta Ads), es frecuente evaluar el éxito únicamente por facturación bruta o ROAS de plataforma. Sin embargo, las comisiones de pasarela, diferencias cambiarias, reembolsos, impuestos y costos operativos de equipo determinan si una estrategia realmente genera caja neta o destruye margen al escalar.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-base font-bold text-slate-900">Objetivo general</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Analizar integralmente los ingresos, costos prorrateados y rentabilidad real de los infoproductos y estrategias de venta mediante metodología CRISP-DM, apoyando la toma de decisiones de escalamiento con evidencia estadística y modelos predictivos interpretables.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-base font-bold text-slate-900">Objetivos específicos</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-600 list-disc pl-5">
              <li>Explorar estadísticamente las bases de publicidad, costos operativos y ventas en RStudio y en el dashboard interactivo.</li>
              <li>Integrar las fuentes bajo la unidad de análisis Producto × Canal × Estrategia × Periodo evitando duplicidades contables.</li>
              <li>Clasificar el desempeño histórico mediante umbrales de margen neto (Escalar, Sostener, Frenar).</li>
              <li>Entrenar y comparar exclusivamente Árbol de Decisión (rpart) y Regresión Logística Multinomial (multinom).</li>
              <li>Asegurar el cumplimiento de la Ley 1581 de 2012 de protección de datos personales en todo el ciclo analítico.</li>
            </ul>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">Criterios de éxito</h3>
            <div className="mt-2 space-y-2 text-sm text-slate-600">
              <p>
                <span className="font-semibold text-slate-800">Éxito de negocio:</span> Identificar con trazabilidad financiera qué combinaciones maximizan utilidad neta real y cuáles deben frenarse antes del próximo lanzamiento.
              </p>
              <p>
                <span className="font-semibold text-slate-800">Éxito de minería de datos:</span> Alcanzar una meta referencial de Accuracy ≥ 80% en conjunto de prueba, manteniendo reglas claras, baja tasa de errores críticos entre ESCALAR y FRENAR, y cero fuga de información.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-base font-bold text-slate-900">Riesgos y restricciones</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-600 list-disc pl-5">
              <li>Ausencia de llaves primarias compartidas entre Meta Ads, Excel de costos e histórico de Hotmart.</li>
              <li>Múltiples monedas de compra (CRC y USD) que exigen validar columnas convertidas sin duplicar montos.</li>
              <li>Posible tamaño muestral acotado a un ciclo de lanzamiento, lo que limita la generalización estadística.</li>
              <li>Restricción metodológica: solo se autorizan Árbol de Decisión y Regresión Logística Multinomial.</li>
            </ul>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-base font-bold text-slate-900">Objetivos de minería de datos</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Construir modelos supervisados de clasificación multiclase (ESCALAR / SOSTENER / FRENAR) mediante <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">rpart::rpart()</span> y <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">nnet::multinom()</span>, sin utilizar el margen neto del periodo objetivo como predictor.
            </p>
          </div>
        </div>
      </section>

      {/* Sources Status */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Estado de fuentes de información</h3>
            <p className="text-xs text-slate-500">
              Las fuentes no cargadas se muestran como &quot;Pendiente de cargar&quot;.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUploadDrawer}
            className="text-xs font-semibold text-[#0B1F3A] hover:underline whitespace-nowrap"
          >
            Administrar archivos
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {sourceList.map((src) => {
            const ds = datasets[src.key];
            return (
              <div key={src.key} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{src.name}</p>
                  <p className="text-xs text-slate-500">Archivo de referencia: {src.expected}</p>
                </div>
                {ds ? (
                  <div className="flex items-center gap-2 text-xs text-emerald-800 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      Cargado: {ds.fileName} · {ds.rowCount} filas · {ds.colCount} variables
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Pendiente de cargar</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <RFoundationBlock
        title="Definición del problema y objetivos en script R"
        rFunctions="FASE 1 · CRISP-DM"
        originNote="Referencia directa del script académico RStudio del proyecto"
        code={`############################################################
# FASE 1. ENTENDIMIENTO DEL NEGOCIO
############################################################
# Pregunta de negocio:
# ¿Qué combinación de producto y estrategia de venta
# debería impulsar y cuál frenar un infoproductor
# para maximizar su rentabilidad real?

# Objetivo:
# Analizar los ingresos, costos y rentabilidad
# de los productos y estrategias de venta.

# Machine Learning autorizado:
# 1. Árbol de Decisión (rpart::rpart)
# 2. Regresión Logística Multinomial (nnet::multinom)`}
      />

      {/* Next Phase Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900">
            Cierre de Fase 1 · Entendimiento del negocio
          </h3>
          <p className="text-xs text-slate-600">
            Pregunta de negocio, KPIs iniciales y fuentes verificadas. Continúa a la exploración estadística en Fase 2.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigatePhase2}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <span>Ir a Fase 2 · Entendimiento de los datos</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  CheckCircle2,
  SlidersHorizontal,
  ArrowUpDown,
  Search,
  ArrowRight,
  FileSpreadsheet,
} from 'lucide-react';
import {
  DatasetKey,
  DecisionMatrixRow,
  DecisionThresholds,
  FinancialMapping,
  ParsedDataset,
} from '../types/analytics';
import {
  computeCommonColumns,
  GlobalKPIResult,
  normalizeDateToPeriod,
} from '../utils/financialPrep';
import { downloadCsvFile } from '../utils/fileParsers';
import { formatCurrencyUSD, formatNumber } from '../utils/stats';
import { RFoundationBlock } from './RFoundationBlock';

interface Phase3DataPrepProps {
  datasets: Record<DatasetKey, ParsedDataset | null>;
  mapping: FinancialMapping;
  onChangeMapping: (next: FinancialMapping) => void;
  thresholds: DecisionThresholds;
  onChangeThresholds: (next: DecisionThresholds) => void;
  decisionRows: DecisionMatrixRow[];
  kpis: GlobalKPIResult;
  integrationWarnings: string[];
  selectedColumnsByDataset: Record<DatasetKey, string[]>;
  onToggleDatasetColumn: (key: DatasetKey, colName: string) => void;
  onSwitchExcelSheet: (key: DatasetKey, sheetName: string) => void;
  preparationConfirmed: boolean;
  onConfirmAndAdvance: () => void;
}

export const Phase3DataPrep: React.FC<Phase3DataPrepProps> = ({
  datasets,
  mapping,
  onChangeMapping,
  thresholds,
  onChangeThresholds,
  decisionRows,
  kpis,
  integrationWarnings,
  selectedColumnsByDataset,
  onToggleDatasetColumn,
  onSwitchExcelSheet,
  preparationConfirmed,
  onConfirmAndAdvance,
}) => {
  const [viewMode, setViewMode] = useState<'prepared' | 'original'>('prepared');
  const [originalTab, setOriginalTab] = useState<DatasetKey>('ventas');
  const [matrixSearch, setMatrixSearch] = useState('');
  const [sortField, setSortField] = useState<'ingresosBrutos' | 'utilidadNeta' | 'margenNeto' | 'ventasCount'>('ingresosBrutos');
  const [sortAsc, setSortAsc] = useState(false);

  const commonCols = useMemo(
    () => computeCommonColumns(datasets.publicidad, datasets.costos, datasets.ventas),
    [datasets]
  );

  // Detectar monedas presentes en ventas y publicidad
  const detectedCurrencies = useMemo(() => {
    const set = new Set<string>();
    if (datasets.ventas && mapping.salesCurrencyCol) {
      for (const r of datasets.ventas.rows) {
        const v = String(r[mapping.salesCurrencyCol] ?? '').trim();
        if (v) set.add(v);
      }
    }
    if (datasets.ventas?.columns.includes('Moneda de compra')) {
      for (const r of datasets.ventas.rows) {
        const v = String(r['Moneda de compra'] ?? '').trim();
        if (v) set.add(`Compra: ${v}`);
      }
    }
    return Array.from(set);
  }, [datasets.ventas, mapping.salesCurrencyCol]);

  // Periodos normalizados
  const detectedPeriods = useMemo(() => {
    const set = new Set<string>();
    if (datasets.ventas && mapping.salesDateCol) {
      for (const r of datasets.ventas.rows) {
        set.add(normalizeDateToPeriod(r[mapping.salesDateCol]));
      }
    }
    if (datasets.publicidad && mapping.adDateCol) {
      for (const r of datasets.publicidad.rows) {
        set.add(normalizeDateToPeriod(r[mapping.adDateCol]));
      }
    }
    return Array.from(set).filter((p) => p !== 'Sin periodo').sort();
  }, [datasets.ventas, datasets.publicidad, mapping.salesDateCol, mapping.adDateCol]);

  const filteredMatrixRows = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    const list = q
      ? decisionRows.filter(
          (r) =>
            r.producto.toLowerCase().includes(q) ||
            r.canal.toLowerCase().includes(q) ||
            r.estrategia.toLowerCase().includes(q) ||
            r.periodo.toLowerCase().includes(q) ||
            r.accion.toLowerCase().includes(q)
        )
      : decisionRows;

    return [...list].sort((a, b) => {
      const va = a[sortField] ?? -Infinity;
      const vb = b[sortField] ?? -Infinity;
      return sortAsc ? Number(va) - Number(vb) : Number(vb) - Number(va);
    });
  }, [decisionRows, matrixSearch, sortField, sortAsc]);

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) setSortAsc((s) => !s);
    else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const ventasCols = datasets.ventas?.columns ?? [];
  const pubCols = datasets.publicidad?.columns ?? [];
  const costCols = datasets.costos?.columns ?? [];

  const handleExportMatrix = () => {
    downloadCsvFile(
      'NARU_Matriz_Decision_CRISP_DM.csv',
      filteredMatrixRows.map((r) => ({
        Producto: r.producto,
        Canal: r.canal,
        Estrategia: r.estrategia,
        Periodo: r.periodo,
        Ventas: r.ventasCount,
        Reembolsos: r.reembolsosCount,
        Ingresos_Brutos_USD: r.ingresosBrutos !== null ? r.ingresosBrutos.toFixed(2) : 'Datos insuficientes',
        Ingresos_Netos_USD: r.ingresosNetos !== null ? r.ingresosNetos.toFixed(2) : 'Datos insuficientes',
        Costos_Conocidos_USD: r.costosTotales !== null ? r.costosTotales.toFixed(2) : 'Datos insuficientes',
        Utilidad_Neta_USD: r.utilidadNeta !== null ? r.utilidadNeta.toFixed(2) : 'Datos insuficientes',
        Margen_Neto_Pct: r.margenNeto !== null ? r.margenNeto.toFixed(2) : 'Datos insuficientes',
        Tipo_Rentabilidad: r.isPartialProfitability ? 'Rentabilidad parcial' : 'Rentabilidad neta real',
        Componentes_Faltantes: r.missingCostComponents.join(' | '),
        Accion: r.accion,
      }))
    );
  };

  const handleExportPreparedForRStudio = () => {
    downloadCsvFile(
      'NARU_Base_Preparada_RStudio.csv',
      decisionRows.map((r) => ({
        Producto: r.producto,
        Canal: r.canal,
        Estrategia: r.estrategia,
        Periodo: r.periodo,
        Ventas: r.ventasCount,
        Reembolsos: r.reembolsosCount,
        Ingresos_Brutos_USD: r.ingresosBrutos !== null ? r.ingresosBrutos.toFixed(2) : '',
        Ingresos_Netos_USD: r.ingresosNetos !== null ? r.ingresosNetos.toFixed(2) : '',
        Comisiones_USD: r.comisiones !== null ? r.comisiones.toFixed(2) : '',
        Publicidad_USD: r.publicidad !== null ? r.publicidad.toFixed(2) : '',
        Costos_Operativos_USD: r.costosOperativos !== null ? r.costosOperativos.toFixed(2) : '',
        Impuestos_USD: r.impuestos !== null ? r.impuestos.toFixed(2) : '',
        Costos_Totales_USD: r.costosTotales !== null ? r.costosTotales.toFixed(2) : '',
        Utilidad_Neta_USD: r.utilidadNeta !== null ? r.utilidadNeta.toFixed(2) : '',
        Margen_Neto_Pct: r.margenNeto !== null ? r.margenNeto.toFixed(2) : '',
        Accion: r.accion,
      }))
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <p className="text-xs font-semibold text-[#0B1F3A]">Fase 3 · Preparación de los datos</p>
        <h1 className="text-2xl font-bold text-slate-900">
          Limpieza, integración de fuentes y construcción de rentabilidad
        </h1>
        <p className="text-sm text-slate-600 max-w-4xl">
          Auditoría de calidad, selección manual de llaves entre bases (sin uniones automáticas engañosas), normalización de fechas y monedas, verificación de componentes financieros y clasificación empresarial sobre la unidad <span className="font-semibold text-slate-900">PRODUCTO × CANAL × ESTRATEGIA × PERIODO</span>.
        </p>
      </section>

      {/* Diagnostic Audit: Missing, Duplicates, Dates, Currencies */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h2 className="text-lg font-bold text-slate-900">
          1. Auditoría de calidad, fechas, monedas y variables comunes
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['publicidad', 'costos', 'ventas'] as DatasetKey[]).map((key) => {
            const ds = datasets[key];
            return (
              <div key={key} className="border border-slate-200 rounded-lg p-4 space-y-2">
                <p className="text-sm font-bold text-slate-900 capitalize">{key}</p>
                {ds ? (
                  <div className="text-xs text-slate-600 space-y-1 tabular-nums">
                    <p>Archivo: <span className="font-medium text-slate-800">{ds.fileName}</span></p>
                    <p>Registros: <span className="font-semibold text-slate-900">{ds.rowCount}</span> · Variables: <span className="font-semibold text-slate-900">{ds.colCount}</span></p>
                    <p>Datos faltantes (NA): <span className="font-semibold text-slate-900">{ds.totalMissing}</span></p>
                    <p>Registros duplicados: <span className="font-semibold text-slate-900">{ds.duplicateCount}</span></p>
                    <p>Variables seleccionadas: <span className="font-semibold text-slate-900">{selectedColumnsByDataset[key]?.length ?? 0}</span></p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Pendiente de cargar</p>
                )}
              </div>
            );
          })}
        </div>

        {/* Intersect / Common columns check */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2">
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70">
            <p className="text-xs font-semibold text-slate-800">intersect(publicidad, ventas)</p>
            <p className="text-xs font-mono text-slate-600 mt-1.5">
              {commonCols.pubVsVentas.length > 0
                ? commonCols.pubVsVentas.join(', ')
                : 'character(0) — Sin columnas con nombre idéntico'}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70">
            <p className="text-xs font-semibold text-slate-800">intersect(costos, ventas)</p>
            <p className="text-xs font-mono text-slate-600 mt-1.5">
              {commonCols.costosVsVentas.length > 0
                ? commonCols.costosVsVentas.join(', ')
                : 'character(0) — Sin columnas con nombre idéntico'}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70">
            <p className="text-xs font-semibold text-slate-800">intersect(publicidad, costos)</p>
            <p className="text-xs font-mono text-slate-600 mt-1.5">
              {commonCols.pubVsCostos.length > 0
                ? commonCols.pubVsCostos.join(', ')
                : 'character(0) — Sin columnas con nombre idéntico'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="font-semibold text-slate-900">Normalización de fechas (YYYY-MM)</p>
            <p className="text-slate-600 mt-1">
              Periodos detectados en fuentes cargadas:{' '}
              <span className="font-mono font-medium text-slate-900">
                {detectedPeriods.length > 0 ? detectedPeriods.join(', ') : 'Pendiente de cargar fechas'}
              </span>
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="font-semibold text-slate-900">Revisión de monedas</p>
            <p className="text-slate-600 mt-1">
              Monedas detectadas:{' '}
              <span className="font-mono font-medium text-slate-900">
                {detectedCurrencies.length > 0 ? detectedCurrencies.join(' · ') : 'Pendiente de cargar'}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Relevant Variable Selection */}
      {(datasets.publicidad || datasets.costos || datasets.ventas) && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              2. Selección de variables relevantes (exclusión de PII garantizada)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Marca o desmarca columnas operativas para la base preparada. Las columnas identificadas como datos personales bajo Ley 1581 permanecen bloqueadas.
            </p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {(['publicidad', 'costos', 'ventas'] as DatasetKey[]).map((key) => {
              const ds = datasets[key];
              if (!ds) return null;
              const activeSet = new Set(selectedColumnsByDataset[key] ?? []);
              return (
                <div key={key} className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <p className="text-xs font-bold text-slate-900 uppercase tracking-wide">{key}</p>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {ds.columnProfiles.map((prof) => (
                      <label
                        key={prof.name}
                        className={`flex items-center gap-2 text-xs ${
                          prof.isPII ? 'text-amber-700 opacity-75 cursor-not-allowed' : 'text-slate-700 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={prof.isPII}
                          checked={!prof.isPII && activeSet.has(prof.name)}
                          onChange={() => onToggleDatasetColumn(key, prof.name)}
                          className="rounded border-slate-300"
                        />
                        <span className="truncate" title={prof.name}>
                          {prof.name} {prof.isPII ? '(Bloqueado PII)' : ''}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Manual Key & Financial Column Mapping */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              3. Mapeo manual de integración y verificación financiera (sin duplicar costos)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Selecciona explícitamente qué columna real alimenta cada dimensión y componente contable. No se asume ningún costo faltante como cero.
            </p>
          </div>

          {datasets.costos?.isExcel && datasets.costos.sheets.length > 0 && (
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-[#0B1F3A] shrink-0" />
              <label htmlFor="phase3-cost-sheet" className="font-semibold text-slate-700 whitespace-nowrap">
                Hoja de Excel (Costos):
              </label>
              <select
                id="phase3-cost-sheet"
                value={datasets.costos.selectedSheet ?? datasets.costos.sheets[0]}
                onChange={(e) => onSwitchExcelSheet('costos', e.target.value)}
                className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-900 font-medium"
              >
                {datasets.costos.sheets.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Ventas → Producto</label>
            <select
              value={mapping.salesProductCol}
              onChange={(e) => onChangeMapping({ ...mapping, salesProductCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {ventasCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Ventas → Canal</label>
            <select
              value={mapping.salesChannelCol}
              onChange={(e) => onChangeMapping({ ...mapping, salesChannelCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {ventasCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Ventas → Estrategia</label>
            <select
              value={mapping.salesStrategyCol}
              onChange={(e) => onChangeMapping({ ...mapping, salesStrategyCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {ventasCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Ventas → Fecha</label>
            <select
              value={mapping.salesDateCol}
              onChange={(e) => onChangeMapping({ ...mapping, salesDateCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {ventasCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Ingresos brutos (USD)</label>
            <select
              value={mapping.salesGrossRevenueCol}
              onChange={(e) => onChangeMapping({ ...mapping, salesGrossRevenueCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {ventasCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Valor recibido productor (USD)</label>
            <select
              value={mapping.salesNetReceivedCol}
              onChange={(e) => onChangeMapping({ ...mapping, salesNetReceivedCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {ventasCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Publicidad → Campaña</label>
            <select
              value={mapping.adCampaignCol}
              onChange={(e) => onChangeMapping({ ...mapping, adCampaignCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {pubCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Publicidad → Gasto (USD)</label>
            <select
              value={mapping.adSpendCol}
              onChange={(e) => onChangeMapping({ ...mapping, adSpendCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {pubCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Costos Op. → Producto/Concepto</label>
            <select
              value={mapping.costProductCol}
              onChange={(e) => onChangeMapping({ ...mapping, costProductCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {costCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Costos Op. → Monto (USD)</label>
            <select
              value={mapping.costAmountCol}
              onChange={(e) => onChangeMapping({ ...mapping, costAmountCol: e.target.value })}
              className={`w-full border rounded-md px-2.5 py-1.5 bg-white ${
                datasets.costos && !mapping.costAmountCol ? 'border-amber-400 bg-amber-50/40' : 'border-slate-300'
              }`}
            >
              <option value="">-- No asignada --</option>
              {costCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {datasets.costos && !mapping.costAmountCol && (
              <p className="text-[11px] text-amber-700 mt-1">
                Selecciona la columna numérica o cambia de hoja Excel arriba.
              </p>
            )}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Ventas → Estatus (reembolsos)</label>
            <select
              value={mapping.salesStatusCol}
              onChange={(e) => onChangeMapping({ ...mapping, salesStatusCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No asignada --</option>
              {ventasCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Ventas → Impuestos</label>
            <select
              value={mapping.salesTaxCol}
              onChange={(e) => onChangeMapping({ ...mapping, salesTaxCol: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="">-- No disponible --</option>
              <option value="__INCLUDED__">Incluidos en pasarela / No aplica en este periodo</option>
              {ventasCols.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        {/* Conceptual Formulas & Warnings */}
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <p className="text-xs font-bold text-slate-800">Fórmulas conceptuales aplicadas (7.1):</p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px] font-mono text-slate-700">
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              Ingresos netos = Ingresos brutos − Reembolsos
            </div>
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              Utilidad neta = Ingresos netos − Comisiones − Publicidad − Costos op. − Impuestos
            </div>
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              Margen neto (%) = (Utilidad neta / Ingresos brutos) × 100
            </div>
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              ROAS = Ingresos atribuidos / Inversión publicitaria
            </div>
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              ROI (%) = (Utilidad neta / Costos totales) × 100
            </div>
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              Ticket promedio = Ingresos brutos / Número de ventas
            </div>
          </div>

          {integrationWarnings.length > 0 && (
            <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 space-y-1">
              {integrationWarnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {!kpis.isPartialProfitability && kpis.utilidadNeta !== null && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 flex items-center gap-2 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Estructura completa verificada: los indicadores reflejan rentabilidad neta real sin componentes faltantes.</span>
            </div>
          )}
        </div>
      </section>

      {/* Interactive Thresholds */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#0B1F3A]" />
            <h2 className="text-lg font-bold text-slate-900">
              4. Reglas de clasificación empresarial (umbrales editables)
            </h2>
          </div>
          <span className="text-xs text-amber-800 font-medium">
            Criterios de negocio propuestos en CRISP-DM; deben ser validados por el experto.
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div className="p-4 rounded-lg border border-red-200 bg-red-50/60 space-y-2">
            <label className="block text-xs font-bold text-red-800">
              FRENAR: Margen neto &lt; {thresholds.frenarMax}%
            </label>
            <input
              type="range"
              min={5}
              max={25}
              step={1}
              value={thresholds.frenarMax}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChangeThresholds({
                  frenarMax: val,
                  escalarMin: Math.max(val + 5, thresholds.escalarMin),
                });
              }}
              className="w-full accent-red-700"
            />
          </div>

          <div className="p-4 rounded-lg border border-amber-200 bg-amber-50/60 space-y-1">
            <p className="text-xs font-bold text-amber-800">
              SOSTENER: {thresholds.frenarMax}% ≤ Margen neto ≤ {thresholds.escalarMin}%
            </p>
            <p className="text-xs text-amber-900/80">
              Incluye ambos límites (criterio cerrado).
            </p>
          </div>

          <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50/60 space-y-2">
            <label className="block text-xs font-bold text-emerald-800">
              ESCALAR: Margen neto &gt; {thresholds.escalarMin}%
            </label>
            <input
              type="range"
              min={15}
              max={60}
              step={1}
              value={thresholds.escalarMin}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChangeThresholds({
                  frenarMax: Math.min(thresholds.frenarMax, val - 5),
                  escalarMin: val,
                });
              }}
              className="w-full accent-emerald-700"
            />
          </div>
        </div>
      </section>

      {/* Bases Originales vs Base Integrada + Decision Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              5. Matriz de decisión (PRODUCTO × CANAL × ESTRATEGIA × PERIODO)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {kpis.isPartialProfitability
                ? 'Indicadores etiquetados como rentabilidad parcial mientras falten componentes de costo.'
                : 'Rentabilidad neta real calculada sobre todas las fuentes integradas.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('prepared')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  viewMode === 'prepared' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Base preparada (Matriz)
              </button>
              <button
                type="button"
                onClick={() => setViewMode('original')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  viewMode === 'original' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Bases originales
              </button>
            </div>

            {decisionRows.length > 0 && (
              <button
                type="button"
                onClick={handleExportMatrix}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-md transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar matriz CSV
              </button>
            )}
          </div>
        </div>

        {viewMode === 'original' ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              {(['publicidad', 'costos', 'ventas'] as DatasetKey[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setOriginalTab(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                    originalTab === k
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {k.toUpperCase()}
                </button>
              ))}
            </div>
            {datasets[originalTab] ? (
              <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-80 overflow-y-auto">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                    <tr>
                      {(selectedColumnsByDataset[originalTab] ?? []).map((c) => (
                        <th key={c} className="px-3 py-2 text-left font-semibold text-slate-700 whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {datasets[originalTab]!.rows.slice(0, 15).map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        {(selectedColumnsByDataset[originalTab] ?? []).map((c) => (
                          <td key={c} className="px-3 py-2 whitespace-nowrap text-slate-800 max-w-[200px] truncate">
                            {String(r[c] ?? 'NA')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Base {originalTab} pendiente de cargar.</p>
            )}
          </div>
        ) : decisionRows.length === 0 ? (
          <div className="p-8 border border-dashed border-slate-300 rounded-lg text-center text-sm text-slate-500">
            Datos insuficientes: carga al menos la base de Ventas y verifica el mapeo de columnas para construir la matriz de decisión.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={matrixSearch}
                  onChange={(e) => setMatrixSearch(e.target.value)}
                  placeholder="Filtrar producto, canal, estrategia..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 w-64"
                />
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {filteredMatrixRows.length} combinaciones
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="min-w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Producto</th>
                    <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Canal</th>
                    <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Estrategia</th>
                    <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Periodo</th>
                    <th className="px-3 py-2.5 text-right font-semibold text-slate-700">
                      <button type="button" onClick={() => handleSort('ventasCount')} className="inline-flex items-center gap-1">
                        Ventas <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold text-slate-700">
                      <button type="button" onClick={() => handleSort('ingresosBrutos')} className="inline-flex items-center gap-1">
                        Ingresos <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Costos</th>
                    <th className="px-3 py-2.5 text-right font-semibold text-slate-700">
                      <button type="button" onClick={() => handleSort('utilidadNeta')} className="inline-flex items-center gap-1">
                        Utilidad neta <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold text-slate-700">
                      <button type="button" onClick={() => handleSort('margenNeto')} className="inline-flex items-center gap-1">
                        Margen neto <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {filteredMatrixRows.map((row) => {
                    const actionColor =
                      row.accion === 'ESCALAR'
                        ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                        : row.accion === 'SOSTENER'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : row.accion === 'FRENAR'
                            ? 'text-red-800 bg-red-50 border-red-200'
                            : 'text-slate-600 bg-slate-100 border-slate-200';
                    return (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{row.producto}</td>
                        <td className="px-3 py-2.5 text-slate-700">{row.canal}</td>
                        <td className="px-3 py-2.5 text-slate-700">{row.estrategia}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">{row.periodo}</td>
                        <td className="px-3 py-2.5 text-right text-slate-800">{row.ventasCount}</td>
                        <td className="px-3 py-2.5 text-right text-slate-900">
                          {row.ingresosBrutos !== null ? formatCurrencyUSD(row.ingresosBrutos) : 'Datos insuficientes'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700">
                          {row.costosTotales !== null ? formatCurrencyUSD(row.costosTotales) : 'Datos insuficientes'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                          {row.utilidadNeta !== null ? (
                            <span>
                              {formatCurrencyUSD(row.utilidadNeta)}
                              {row.isPartialProfitability && (
                                <span className="block text-[10px] font-normal text-amber-700">
                                  Rentabilidad parcial
                                </span>
                              )}
                            </span>
                          ) : (
                            'Datos insuficientes'
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                          {row.margenNeto !== null ? `${formatNumber(row.margenNeto)}%` : 'Datos insuficientes'}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${actionColor}`}>
                            {row.accion}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <RFoundationBlock
          title="Verificación de variables comunes y fórmulas de rentabilidad"
          rFunctions="intersect(), mutate(), ifelse()"
          originNote="Integración y clasificación ejecutada en navegador sobre los mapeos verificados"
          code={`# Variables comunes entre bases
intersect(names(publicidad), names(ventas))
intersect(names(costos), names(ventas))
intersect(names(publicidad), names(costos))

# Clasificación propuesta sobre margen neto
accion <- ifelse(margen_neto < ${thresholds.frenarMax}, "FRENAR",
          ifelse(margen_neto > ${thresholds.escalarMin}, "ESCALAR", "SOSTENER"))`}
        />
      </section>

      {/* Confirm Preparation & Advance to Phase 4 */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {preparationConfirmed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <SlidersHorizontal className="w-4 h-4 text-[#0B1F3A] shrink-0" />
            )}
            <h3 className="text-sm font-bold text-slate-900">
              {preparationConfirmed
                ? 'Preparación de datos confirmada'
                : 'Cierre de Fase 3 · Confirmar preparación de datos'}
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            {decisionRows.length > 0
              ? `${decisionRows.length} combinaciones listas (${kpis.isPartialProfitability ? 'marcadas como rentabilidad parcial hasta completar componentes faltantes' : 'estructura financiera completa'}). Puedes exportar la base preparada para RStudio y continuar a Fase 4 · Modelado.`
              : 'Carga la base de Ventas y verifica el mapeo de columnas para habilitar el avance hacia Fase 4.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={decisionRows.length === 0}
            onClick={handleExportPreparedForRStudio}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar base preparada (CSV)
          </button>

          <button
            type="button"
            disabled={decisionRows.length === 0}
            onClick={onConfirmAndAdvance}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <span>
              {preparationConfirmed
                ? 'Ir a Fase 4 · Modelado'
                : 'Confirmar preparación y avanzar a Fase 4'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
};

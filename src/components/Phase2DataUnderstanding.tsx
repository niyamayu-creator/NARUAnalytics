import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ScatterChart,
  Scatter,
} from 'recharts';
import {
  Upload,
  Search,
  Download,
  ArrowUpDown,
  FileSpreadsheet,
  AlertTriangle,
  Shield,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import {
  BoxplotStats,
  DatasetKey,
  DescriptiveStatRow,
  ParsedDataset,
  RStudioArtifacts,
} from '../types/analytics';
import {
  computeBoxplotStats,
  computeCorrelationMatrix,
  computeDescriptiveStats,
  computeFrequencies,
  computeHistogramBins,
  computePearsonCorrelation,
  computeQuantiles,
  extractNumericSeries,
  formatNumber,
  toFiniteNumber,
} from '../utils/stats';
import { maskPIIValue } from '../utils/pii';
import { downloadCsvFile } from '../utils/fileParsers';
import { RFoundationBlock } from './RFoundationBlock';

interface Phase2DataUnderstandingProps {
  datasets: Record<DatasetKey, ParsedDataset | null>;
  rArtifacts: RStudioArtifacts;
  onUploadDataset: (key: DatasetKey, file: File) => Promise<void>;
  onSwitchExcelSheet: (key: DatasetKey, sheetName: string) => void;
  onUploadRArtifact: (
    kind: 'inventario' | 'estructura' | 'descriptivosPublicidad' | 'descriptivosCostos' | 'descriptivosVentas',
    file: File
  ) => Promise<void>;
  onOpenUploadDrawer: () => void;
  onAdvancePhase3: () => void;
}

const TAB_INFO: Array<{ key: DatasetKey; label: string; rObj: string; expectedFile: string }> = [
  {
    key: 'publicidad',
    label: 'Publicidad',
    rObj: 'publicidad',
    expectedFile: 'Informe-lanzamiento 01 natalia-abr-1-2026-al-abr-30-2026.csv',
  },
  {
    key: 'costos',
    label: 'Costos operativos',
    rObj: 'costos',
    expectedFile: 'Naru_Costos_Operativos_Prorrateo.xlsx',
  },
  {
    key: 'ventas',
    label: 'Ventas',
    rObj: 'ventas',
    expectedFile: 'sales_history_20261126150507_3EAF340A1466252454344700353.csv',
  },
];

const BoxplotSvg: React.FC<{ stats: BoxplotStats }> = ({ stats }) => {
  const width = 620;
  const height = 180;
  const padL = 48;
  const padR = 32;
  const plotW = width - padL - padR;

  const span = stats.max - stats.min || 1;
  const scaleX = (val: number) => padL + ((val - stats.min) / span) * plotW;

  const xMinW = scaleX(stats.lowerWhisker);
  const xQ1 = scaleX(stats.q1);
  const xMed = scaleX(stats.median);
  const xQ3 = scaleX(stats.q3);
  const xMaxW = scaleX(stats.upperWhisker);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full max-w-[660px] h-auto mx-auto"
        role="img"
        aria-label={`Boxplot de ${stats.variable}`}
      >
        {/* Axis line */}
        <line x1={padL} y1={135} x2={width - padR} y2={135} stroke="#cbd5e1" strokeWidth="1" />
        {/* Lower & upper whiskers */}
        <line x1={xMinW} y1={72} x2={xQ1} y2={72} stroke="#0B1F3A" strokeWidth="2" />
        <line x1={xMinW} y1={56} x2={xMinW} y2={88} stroke="#0B1F3A" strokeWidth="2" />
        <line x1={xQ3} y1={72} x2={xMaxW} y2={72} stroke="#0B1F3A" strokeWidth="2" />
        <line x1={xMaxW} y1={56} x2={xMaxW} y2={88} stroke="#0B1F3A" strokeWidth="2" />

        {/* IQR Box */}
        <rect
          x={xQ1}
          y={44}
          width={Math.max(4, xQ3 - xQ1)}
          height={56}
          fill="#dbeafe"
          stroke="#0B1F3A"
          strokeWidth="2"
          rx="2"
        />
        {/* Median line */}
        <line x1={xMed} y1={44} x2={xMed} y2={100} stroke="#b91c1c" strokeWidth="2.5" />

        {/* Outliers */}
        {stats.outliers.slice(0, 60).map((o, idx) => (
          <circle
            key={`${o}-${idx}`}
            cx={scaleX(o)}
            cy={72}
            r={3.5}
            fill="#d97706"
            stroke="#78350f"
            strokeWidth="1"
          />
        ))}

        {/* Labels */}
        <text x={xMinW} y={154} textAnchor="middle" fontSize="10" fill="#475569">
          Bigote inf: {formatNumber(stats.lowerWhisker, 2)}
        </text>
        <text x={xQ1} y={34} textAnchor="middle" fontSize="10" fill="#0f172a">
          Q1: {formatNumber(stats.q1, 2)}
        </text>
        <text x={xMed} y={120} textAnchor="middle" fontSize="10" fontWeight="600" fill="#b91c1c">
          Med: {formatNumber(stats.median, 2)}
        </text>
        <text x={xQ3} y={34} textAnchor="middle" fontSize="10" fill="#0f172a">
          Q3: {formatNumber(stats.q3, 2)}
        </text>
        <text x={xMaxW} y={154} textAnchor="middle" fontSize="10" fill="#475569">
          Bigote sup: {formatNumber(stats.upperWhisker, 2)}
        </text>
      </svg>
    </div>
  );
};

export const Phase2DataUnderstanding: React.FC<Phase2DataUnderstandingProps> = ({
  datasets,
  rArtifacts,
  onUploadDataset,
  onSwitchExcelSheet,
  onUploadRArtifact,
  onOpenUploadDrawer,
  onAdvancePhase3,
}) => {
  const [activeTab, setActiveTab] = useState<DatasetKey>('publicidad');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortCol, setSortCol] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [showAllRows, setShowAllRows] = useState(false);

  const [statsSource, setStatsSource] = useState<'browser' | 'rstudio'>('browser');
  const [selectedCatCol, setSelectedCatCol] = useState<string>('');
  const [selectedQuantileCol, setSelectedQuantileCol] = useState<string>('');
  const [selectedHistCol, setSelectedHistCol] = useState<string>('');
  const [selectedBoxCol, setSelectedBoxCol] = useState<string>('');
  const [scatterX, setScatterX] = useState<string>('');
  const [scatterY, setScatterY] = useState<string>('');

  const ds = datasets[activeTab];
  const tabMeta = TAB_INFO.find((t) => t.key === activeTab)!;

  const numericCols = useMemo(
    () => (ds ? ds.columnProfiles.filter((c) => c.type === 'numeric').map((c) => c.name) : []),
    [ds]
  );

  // Variables categóricas reales no PII (dando prioridad a 2..20 categorías como en script R)
  const categoricalCols = useMemo(() => {
    if (!ds) return [];
    return ds.columnProfiles.filter(
      (c) => (c.type === 'categorical' || c.type === 'date') && !c.isPII && c.uniqueCount >= 2
    );
  }, [ds]);

  const effectiveCatCol = useMemo(() => {
    if (categoricalCols.some((c) => c.name === selectedCatCol)) return selectedCatCol;
    const within20 = categoricalCols.find((c) => c.uniqueCount >= 2 && c.uniqueCount <= 20);
    return within20?.name ?? categoricalCols[0]?.name ?? '';
  }, [categoricalCols, selectedCatCol]);

  const effectiveQuantileCol = numericCols.includes(selectedQuantileCol)
    ? selectedQuantileCol
    : numericCols[0] ?? '';

  const effectiveHistCol = numericCols.includes(selectedHistCol)
    ? selectedHistCol
    : numericCols[0] ?? '';

  const effectiveBoxCol = numericCols.includes(selectedBoxCol)
    ? selectedBoxCol
    : numericCols[0] ?? '';

  const effectiveScatterX = numericCols.includes(scatterX) ? scatterX : numericCols[0] ?? '';
  const effectiveScatterY = numericCols.includes(scatterY)
    ? scatterY
    : numericCols[1] ?? numericCols[0] ?? '';

  // Descriptivos navegador vs RStudio
  const browserDescriptives = useMemo(
    () => (ds ? computeDescriptiveStats(ds.rows, numericCols) : []),
    [ds, numericCols]
  );

  const importedDescriptives: DescriptiveStatRow[] | null = useMemo(() => {
    if (activeTab === 'publicidad') return rArtifacts.descriptivosPublicidad?.rows ?? null;
    if (activeTab === 'costos') return rArtifacts.descriptivosCostos?.rows ?? null;
    return rArtifacts.descriptivosVentas?.rows ?? null;
  }, [activeTab, rArtifacts]);

  const activeDescriptives =
    statsSource === 'rstudio' && importedDescriptives ? importedDescriptives : browserDescriptives;

  // Frecuencias
  const frequencies = useMemo(() => {
    if (!ds || !effectiveCatCol) return [];
    return computeFrequencies(ds.rows, effectiveCatCol);
  }, [ds, effectiveCatCol]);

  // Cuantiles
  const quantilesAll = useMemo(
    () => (ds ? computeQuantiles(ds.rows, numericCols) : []),
    [ds, numericCols]
  );

  // Histograma
  const histValues = useMemo(
    () => (ds && effectiveHistCol ? extractNumericSeries(ds.rows, effectiveHistCol) : []),
    [ds, effectiveHistCol]
  );
  const histBins = useMemo(() => computeHistogramBins(histValues), [histValues]);

  // Boxplot
  const boxplotStats = useMemo(
    () => (ds && effectiveBoxCol ? computeBoxplotStats(ds.rows, effectiveBoxCol) : null),
    [ds, effectiveBoxCol]
  );

  // Dispersión
  const scatterData = useMemo(() => {
    if (!ds || !effectiveScatterX || !effectiveScatterY) return [];
    const pts: Array<{ x: number; y: number }> = [];
    for (const row of ds.rows) {
      const x = toFiniteNumber(row[effectiveScatterX]);
      const y = toFiniteNumber(row[effectiveScatterY]);
      if (x !== null && y !== null) pts.push({ x, y });
    }
    return pts.slice(0, 500);
  }, [ds, effectiveScatterX, effectiveScatterY]);

  const scatterCorr = useMemo(() => {
    if (!ds || !effectiveScatterX || !effectiveScatterY) return { r: null, n: 0 };
    return computePearsonCorrelation(ds.rows, effectiveScatterX, effectiveScatterY);
  }, [ds, effectiveScatterX, effectiveScatterY]);

  // Matriz de correlaciones (limitada a hasta 10 variables numéricas legibles a la vez)
  const corrColumns = numericCols.slice(0, 10);
  const corrMatrix = useMemo(
    () => (ds && corrColumns.length > 1 ? computeCorrelationMatrix(ds.rows, corrColumns) : null),
    [ds, corrColumns]
  );

  // Filas filtradas y ordenadas para tabla exploratoria (con máscara PII obligatoria)
  const visibleRows = useMemo(() => {
    if (!ds) return [];
    let rows = ds.rows;
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      rows = rows.filter((row) =>
        ds.columnProfiles.some((prof) => {
          if (prof.isPII) return false;
          const v = row[prof.name];
          return v !== null && v !== undefined && String(v).toLowerCase().includes(q);
        })
      );
    }
    if (sortCol) {
      rows = [...rows].sort((a, b) => {
        const va = a[sortCol];
        const vb = b[sortCol];
        const na = toFiniteNumber(va);
        const nb = toFiniteNumber(vb);
        if (na !== null && nb !== null) {
          return sortDir === 'asc' ? na - nb : nb - na;
        }
        const sa = String(va ?? '');
        const sb = String(vb ?? '');
        return sortDir === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
      });
    }
    return showAllRows ? rows.slice(0, 100) : rows.slice(0, 5);
  }, [ds, searchTerm, sortCol, sortDir, showAllRows]);

  const toggleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header + 3 Tabs */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#0B1F3A]">Fase 2 · Entendimiento de los datos</p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              Exploración y estadística descriptiva
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Reproducción interactiva de los procedimientos del script en RStudio (head, str, dim, psych::describe, CV, table, quantile, hist, boxplot, cor).
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUploadDrawer}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Cargar o reemplazar bases
          </button>
        </div>

        {/* Dataset Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {TAB_INFO.map((tab) => {
            const loaded = Boolean(datasets[tab.key]);
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setSortCol('');
                  setSearchTerm('');
                  setShowAllRows(false);
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label} · {loaded ? `${datasets[tab.key]!.rowCount} reg.` : 'Pendiente'}
              </button>
            );
          })}
        </div>
      </section>

      {/* Pending State for current tab */}
      {!ds ? (
        <section className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center space-y-4">
          <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto" />
          <div className="max-w-lg mx-auto space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900">
              {tabMeta.label}: Pendiente de cargar
            </h2>
            <p className="text-sm text-slate-600">
              Carga el archivo <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{tabMeta.expectedFile}</span> para ejecutar la exploración de estructura, estadística descriptiva, cuantiles y gráficos.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-lg transition-colors">
              <Upload className="w-4 h-4" />
              Seleccionar archivo de {tabMeta.label}
              <input
                type="file"
                accept={activeTab === 'costos' ? '.xlsx,.xls,.csv' : '.csv,.txt,.xlsx,.xls'}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadDataset(activeTab, file);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={onOpenUploadDrawer}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Abrir gestor completo
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* 6.1 Summary & Excel sheet selector */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  6.1. Carga y exploración de datos · {ds.fileName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Detección automática de columnas, tipos de datos, valores faltantes y duplicados. Columnas personales anonimizadas bajo Ley 1581.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {ds.isExcel && ds.sheets.length > 0 && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="excel-sheet-select" className="text-xs font-medium text-slate-600">
                      Hoja Excel:
                    </label>
                    <select
                      id="excel-sheet-select"
                      value={ds.selectedSheet}
                      onChange={(e) => onSwitchExcelSheet(activeTab, e.target.value)}
                      className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-800"
                    >
                      {ds.sheets.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                )}

                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  Reemplazar archivo
                  <input
                    type="file"
                    accept={activeTab === 'costos' ? '.xlsx,.xls,.csv' : '.csv,.txt,.xlsx,.xls'}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadDataset(activeTab, f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Dimension KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="border border-slate-200 rounded-lg p-3">
                <p className="text-[11px] text-slate-500">Registros (nrow)</p>
                <p className="text-lg font-bold tabular-nums text-slate-900 mt-1">{ds.rowCount}</p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <p className="text-[11px] text-slate-500">Variables (ncol)</p>
                <p className="text-lg font-bold tabular-nums text-slate-900 mt-1">{ds.colCount}</p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <p className="text-[11px] text-slate-500">Numéricas</p>
                <p className="text-lg font-bold tabular-nums text-slate-900 mt-1">{numericCols.length}</p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <p className="text-[11px] text-slate-500">Categóricas / Fecha</p>
                <p className="text-lg font-bold tabular-nums text-slate-900 mt-1">
                  {ds.columnProfiles.filter((c) => c.type === 'categorical' || c.type === 'date').length}
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <p className="text-[11px] text-slate-500">Datos faltantes (NA)</p>
                <p className="text-lg font-bold tabular-nums text-slate-900 mt-1">{ds.totalMissing}</p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <p className="text-[11px] text-slate-500">Duplicados exactos</p>
                <p className="text-lg font-bold tabular-nums text-slate-900 mt-1">{ds.duplicateCount}</p>
              </div>
            </div>

            {/* First 5 rows / interactive table */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    {showAllRows ? 'Vista de registros (máx. 100 filas)' : 'Primeras 5 filas — head(df, 5)'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAllRows((v) => !v)}
                    className="text-xs font-medium text-[#0B1F3A] hover:underline"
                  >
                    {showAllRows ? 'Ver solo primeras 5' : 'Explorar más filas'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar en registros..."
                      className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 w-56"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {ds.columnProfiles.map((prof) => (
                        <th
                          key={prof.name}
                          className="px-3 py-2.5 text-left font-semibold text-slate-700 whitespace-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(prof.name)}
                            className="inline-flex items-center gap-1 hover:text-slate-950"
                          >
                            <span>{prof.name}</span>
                            {prof.isPII && (
                              <Shield className="w-3 h-3 text-amber-700" aria-label="Dato personal protegido" />
                            )}
                            <ArrowUpDown className="w-3 h-3 text-slate-400" />
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/80">
                        {ds.columnProfiles.map((prof) => {
                          const rawVal = row[prof.name];
                          const display = prof.isPII
                            ? maskPIIValue(rawVal, prof.name)
                            : rawVal === null || rawVal === undefined
                              ? 'NA'
                              : String(rawVal);
                          return (
                            <td
                              key={prof.name}
                              className={`px-3 py-2 whitespace-nowrap max-w-[220px] truncate tabular-nums ${
                                prof.isPII
                                  ? 'text-amber-800 bg-amber-50/40 font-mono text-[11px]'
                                  : rawVal === null || rawVal === undefined
                                    ? 'text-slate-400 italic'
                                    : 'text-slate-800'
                              }`}
                              title={prof.isPII ? 'Protegido bajo Ley 1581 de 2012' : display}
                            >
                              {display}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Column structure str() + colSums(is.na()) */}
            <div className="space-y-2 pt-2">
              <h3 className="text-sm font-bold text-slate-900">
                Estructura de columnas y datos faltantes — str() / names() / colSums(is.na())
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-72 overflow-y-auto">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold text-slate-700">#</th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-700">Nombre de columna</th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-700">Tipo detectado</th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-700">Clase R</th>
                      <th className="px-3 py-2 text-right font-semibold text-slate-700">Faltantes (NA)</th>
                      <th className="px-3 py-2 text-right font-semibold text-slate-700">% Faltante</th>
                      <th className="px-3 py-2 text-right font-semibold text-slate-700">Valores únicos</th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-700">Clasificación ética</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ds.columnProfiles.map((c, idx) => (
                      <tr key={c.name} className="hover:bg-slate-50">
                        <td className="px-3 py-2 tabular-nums text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{c.name}</td>
                        <td className="px-3 py-2 text-slate-700 capitalize">{c.type}</td>
                        <td className="px-3 py-2 font-mono text-slate-600">{c.rClass}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-800">{c.missingCount}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {formatNumber(c.missingPct, 1)}%
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-800">{c.uniqueCount}</td>
                        <td className="px-3 py-2">
                          {c.isPII ? (
                            <span className="text-amber-800 font-medium">PII anonimizado ({c.piiReason})</span>
                          ) : (
                            <span className="text-slate-500">Variable operativa</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <RFoundationBlock
              title="Importación y estructura de la base"
              rFunctions="head(), str(), dim(), names(), colSums(is.na()), sum(duplicated())"
              originNote="Cálculo ejecutado localmente en navegador replicando el script R"
              code={`${tabMeta.rObj} <- ${ds.isExcel ? `read_excel("${ds.fileName}", sheet = "${ds.selectedSheet}")` : `read_delim("${ds.fileName}", delim = NULL)`}
head(${tabMeta.rObj}, 5)
str(${tabMeta.rObj})
dim(${tabMeta.rObj}) # ${ds.rowCount} filas x ${ds.colCount} columnas
names(${tabMeta.rObj})
colSums(is.na(${tabMeta.rObj}))
sum(duplicated(${tabMeta.rObj})) # ${ds.duplicateCount} duplicados`}
            />
          </section>

          {/* Imported RStudio Inventory / Structure viewer if uploaded */}
          {(rArtifacts.inventario || rArtifacts.estructura) && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                Salidas estructurales importadas desde RStudio
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {rArtifacts.inventario && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Inventario importado ({rArtifacts.inventario.fileName})
                    </p>
                    <div className="border border-slate-200 rounded-lg overflow-x-auto">
                      <table className="min-w-full text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            {rArtifacts.inventario.columns.map((c) => (
                              <th key={c} className="px-3 py-2 text-left font-semibold text-slate-700">{c}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rArtifacts.inventario.rows.map((r, i) => (
                            <tr key={i}>
                              {rArtifacts.inventario!.columns.map((c) => (
                                <td key={c} className="px-3 py-2 tabular-nums text-slate-800">{String(r[c] ?? '')}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {rArtifacts.estructura && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Estructura_Bases.txt ({rArtifacts.estructura.fileName})
                    </p>
                    <pre className="p-3 bg-slate-950 text-slate-100 text-[11px] font-mono rounded-lg max-h-56 overflow-auto">
                      {rArtifacts.estructura.text}
                    </pre>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 6.2 Descriptive Statistics */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  6.2. Estadística descriptiva — psych::describe() y CV()
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  CV = (Desviación estándar / Media) × 100. Se retorna N/A si n &lt; 2, Media ≤ 0 o existen valores negativos.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setStatsSource('browser')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      statsSource === 'browser' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Calculado en navegador
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatsSource('rstudio')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      statsSource === 'rstudio' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Importado de RStudio {importedDescriptives ? '✓' : ''}
                  </button>
                </div>

                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  Importar Descriptivos_*.csv
                  <input
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const kind =
                          activeTab === 'publicidad'
                            ? 'descriptivosPublicidad'
                            : activeTab === 'costos'
                              ? 'descriptivosCostos'
                              : 'descriptivosVentas';
                        onUploadRArtifact(kind, f);
                        setStatsSource('rstudio');
                      }
                      e.target.value = '';
                    }}
                  />
                </label>

                {activeDescriptives.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsvFile(
                        `Descriptivos_${activeTab}_NARU.csv`,
                        activeDescriptives.map((r) => ({
                          Variable: r.variable,
                          n: r.n,
                          Media: r.mean ?? 'NA',
                          Mediana: r.median ?? 'NA',
                          Desv_Est: r.sd ?? 'NA',
                          Minimo: r.min ?? 'NA',
                          Maximo: r.max ?? 'NA',
                          Rango: r.range ?? 'NA',
                          Asimetria: r.skew ?? 'NA',
                          Curtosis: r.kurtosis ?? 'NA',
                          CV_pct: r.cv ?? 'NA',
                          Origen: r.source,
                        }))
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-md transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar CSV
                  </button>
                )}
              </div>
            </div>

            {statsSource === 'rstudio' && !importedDescriptives ? (
              <div className="p-6 border border-dashed border-slate-300 rounded-lg text-center text-sm text-slate-600">
                Archivo de descriptivos de RStudio para <span className="font-semibold">{tabMeta.label}</span> pendiente de cargar. Importa <span className="font-mono text-xs">Descriptivos_{tabMeta.label.split(' ')[0]}.csv</span> generado por tu script R.
              </div>
            ) : activeDescriptives.length === 0 ? (
              <div className="p-6 border border-slate-200 rounded-lg text-sm text-slate-500">
                No se detectaron variables numéricas suficientes en esta base para calcular estadística descriptiva.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-semibold text-slate-700">Variable</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">n</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Media</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Mediana</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Desv. Est.</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Mínimo</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Máximo</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Rango</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Asimetría</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">Curtosis</th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-700">CV (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {activeDescriptives.map((row) => (
                      <tr key={row.variable} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-medium text-slate-900">{row.variable}</td>
                        <td className="px-3 py-2 text-right text-slate-700">{row.n}</td>
                        <td className="px-3 py-2 text-right text-slate-800">{formatNumber(row.mean)}</td>
                        <td className="px-3 py-2 text-right text-slate-800">{formatNumber(row.median)}</td>
                        <td className="px-3 py-2 text-right text-slate-800">{formatNumber(row.sd)}</td>
                        <td className="px-3 py-2 text-right text-slate-700">{formatNumber(row.min)}</td>
                        <td className="px-3 py-2 text-right text-slate-700">{formatNumber(row.max)}</td>
                        <td className="px-3 py-2 text-right text-slate-700">{formatNumber(row.range)}</td>
                        <td className="px-3 py-2 text-right text-slate-700">{formatNumber(row.skew)}</td>
                        <td className="px-3 py-2 text-right text-slate-700">{formatNumber(row.kurtosis)}</td>
                        <td
                          className="px-3 py-2 text-right font-semibold text-slate-900"
                          title={row.cvReason ?? ''}
                        >
                          {row.cv !== null ? `${formatNumber(row.cv)}%` : 'N/A'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <RFoundationBlock
              title="Estadística descriptiva y Coeficiente de Variación"
              rFunctions="psych::describe(), CV()"
              originNote={
                statsSource === 'rstudio' && importedDescriptives
                  ? 'Mostrando resultados importados directamente desde RStudio'
                  : 'Calculado en el navegador con fórmula equivalente a psych::describe (type = 3) y CV() de R'
              }
              code={`CV <- function(var){
  var <- var[is.finite(var)]
  if(length(var) < 2) return(NA_real_)
  if(mean(var) <= 0 || any(var < 0)) return(NA_real_)
  (sd(var)/mean(var))*100
}
num_vars <- ${tabMeta.rObj}[, sapply(${tabMeta.rObj}, is.numeric), drop = FALSE]
cvs <- apply(num_vars, 2, CV)
descriptivos <- cbind(psych::describe(num_vars), cvs)`}
            />
          </section>

          {/* 6.3 Frequencies & Proportions */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  6.3. Frecuencias y proporciones — table() y prop.table()
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Las variables personales e identificadores individuales están excluidos para proteger la privacidad (Ley 1581).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="cat-col-select" className="text-xs font-medium text-slate-600">
                  Variable categórica:
                </label>
                <select
                  id="cat-col-select"
                  value={effectiveCatCol}
                  onChange={(e) => setSelectedCatCol(e.target.value)}
                  className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-800 max-w-[240px]"
                >
                  {categoricalCols.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.uniqueCount} cat.)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {frequencies.length === 0 ? (
              <p className="text-sm text-slate-500">No hay variables categóricas válidas para graficar frecuencias.</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold text-slate-700">Categoría</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">Frecuencia absoluta</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">Frecuencia relativa</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">Porcentaje</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {frequencies.slice(0, 30).map((f) => (
                        <tr key={f.category} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-medium text-slate-900 max-w-[220px] truncate" title={f.category}>
                            {f.category}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-800">{f.count}</td>
                          <td className="px-3 py-2 text-right text-slate-700">{formatNumber(f.relative, 4)}</td>
                          <td className="px-3 py-2 text-right font-semibold text-slate-900">
                            {formatNumber(f.percent, 2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="border border-slate-200 rounded-lg p-4">
                  <p className="text-xs font-semibold text-slate-800 mb-3">
                    Distribución de frecuencias: {effectiveCatCol}
                  </p>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={frequencies.slice(0, 12).map((f) => ({
                          name: f.category.length > 20 ? `${f.category.slice(0, 18)}…` : f.category,
                          Frecuencia: f.count,
                        }))}
                        margin={{ top: 8, right: 12, left: 0, bottom: 32 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 10, fill: '#475569' }}
                          angle={-20}
                          textAnchor="end"
                          interval={0}
                        />
                        <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                        <Tooltip />
                        <Bar dataKey="Frecuencia" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            <RFoundationBlock
              title="Frecuencias absolutas y relativas"
              rFunctions="table(), prop.table(), barplot()"
              originNote="Calculado en el navegador sobre la variable real seleccionada"
              code={
                effectiveCatCol
                  ? `frecuencias <- table(${tabMeta.rObj}[["${effectiveCatCol}"]])
print(frecuencias)
print(prop.table(frecuencias))
barplot(frecuencias, main = "${tabMeta.label}: ${effectiveCatCol}", ylab = "Frecuencia")`
                  : `# Seleccione una variable categórica válida`
              }
            />
          </section>

          {/* 6.4 Quantiles */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  6.4. Cuantiles — quantile(..., probs = c(.005, .01, .25, .50, .75, .99, .995))
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Revisión de valores extremos en colas inferior (0.5%, 1%) y superior (99%, 99.5%) junto con cuartiles.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="quant-col-select" className="text-xs font-medium text-slate-600">
                  Variable numérica:
                </label>
                <select
                  id="quant-col-select"
                  value={effectiveQuantileCol}
                  onChange={(e) => setSelectedQuantileCol(e.target.value)}
                  className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-800 max-w-[240px]"
                >
                  {numericCols.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            {quantilesAll.length === 0 ? (
              <p className="text-sm text-slate-500">No hay variables numéricas disponibles.</p>
            ) : (
              <>
                {effectiveQuantileCol && (() => {
                  const qRow = quantilesAll.find((q) => q.variable === effectiveQuantileCol);
                  if (!qRow) return null;
                  const items = [
                    { label: '0.5%', val: qRow.q005 },
                    { label: '1%', val: qRow.q01 },
                    { label: '25% (Q1)', val: qRow.q25 },
                    { label: '50% (Mediana)', val: qRow.q50 },
                    { label: '75% (Q3)', val: qRow.q75 },
                    { label: '99%', val: qRow.q99 },
                    { label: '99.5%', val: qRow.q995 },
                  ];
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                      {items.map((item) => (
                        <div key={item.label} className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
                          <p className="text-[11px] font-medium text-slate-500">Cuantil {item.label}</p>
                          <p className="text-base font-bold tabular-nums text-slate-900 mt-1">
                            {formatNumber(item.val)}
                          </p>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold text-slate-700">Variable</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">0.5%</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">1%</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">25%</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">50%</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">75%</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">99%</th>
                        <th className="px-3 py-2 text-right font-semibold text-slate-700">99.5%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {quantilesAll.map((q) => (
                        <tr
                          key={q.variable}
                          className={q.variable === effectiveQuantileCol ? 'bg-slate-100/70 font-semibold' : 'hover:bg-slate-50'}
                        >
                          <td className="px-3 py-2 text-slate-900">{q.variable}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(q.q005)}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(q.q01)}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(q.q25)}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(q.q50)}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(q.q75)}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(q.q99)}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(q.q995)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <RFoundationBlock
              title="Cálculo de cuantiles"
              rFunctions="quantile(..., probs = c(.005, .01, .25, .50, .75, .99, .995))"
              originNote="Calculado en el navegador con interpolación tipo 7 idéntica a quantile() en R"
              code={
                effectiveQuantileCol
                  ? `quantile(${tabMeta.rObj}[["${effectiveQuantileCol}"]], probs = c(.005, .01, .25, .50, .75, .99, .995), na.rm = TRUE)`
                  : `# Sin variable numérica seleccionada`
              }
            />
          </section>

          {/* 6.5 Statistical Visualizations */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                6.5. Visualizaciones estadísticas — hist(), boxplot() y cor()
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Los valores extremos se identifican visual y estadísticamente, sin eliminarse automáticamente. La correlación no implica causalidad.
              </p>
            </div>

            {numericCols.length === 0 ? (
              <p className="text-sm text-slate-500">No hay variables numéricas para graficar.</p>
            ) : (
              <div className="space-y-8">
                {/* Histogram & Boxplot */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Histogram */}
                  <div className="border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">Histograma de distribución</h3>
                      <select
                        value={effectiveHistCol}
                        onChange={(e) => setSelectedHistCol(e.target.value)}
                        className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white max-w-[200px]"
                        aria-label="Variable para histograma"
                      >
                        {numericCols.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <p className="text-xs text-slate-600">
                      Título: Distribución de {effectiveHistCol} · Eje X: {effectiveHistCol} · Eje Y: Frecuencia (n = {histValues.length})
                    </p>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={histBins} margin={{ top: 8, right: 12, left: 0, bottom: 28 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="rangeLabel"
                            tick={{ fontSize: 10, fill: '#475569' }}
                            angle={-20}
                            textAnchor="end"
                            interval={0}
                          />
                          <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                          <Tooltip />
                          <Bar dataKey="count" name="Frecuencia" fill="#1e40af" radius={[3, 3, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Interpretación: Agrupa las observaciones en intervalos de clase (regla de Sturges) para observar concentración central, dispersión y asimetría de {effectiveHistCol}.
                    </p>
                  </div>

                  {/* Boxplot */}
                  <div className="border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">Diagrama de caja y bigotes (Boxplot)</h3>
                      <select
                        value={effectiveBoxCol}
                        onChange={(e) => setSelectedBoxCol(e.target.value)}
                        className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white max-w-[200px]"
                        aria-label="Variable para boxplot"
                      >
                        {numericCols.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>

                    {boxplotStats ? (
                      <>
                        <p className="text-xs text-slate-600">
                          Título: Dispersión y atípicos de {boxplotStats.variable} · Mediana: {formatNumber(boxplotStats.median)} · IQR: {formatNumber(boxplotStats.iqr)}
                        </p>
                        <BoxplotSvg stats={boxplotStats} />
                        <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-700 flex items-start gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold">
                              Valores extremos detectados (regla 1.5×IQR): {boxplotStats.outliers.length}
                            </span>
                            {boxplotStats.outliers.length > 0 ? (
                              <span>
                                {' '}· Valores observados (conservados sin eliminar):{' '}
                                {boxplotStats.outliers.slice(0, 8).map((v) => formatNumber(v)).join(', ')}
                                {boxplotStats.outliers.length > 8 ? '…' : ''}
                              </span>
                            ) : (
                              <span> · No se identificaron valores extremos fuera de los bigotes.</span>
                            )}
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500 py-10 text-center">
                        Se requieren al menos 2 observaciones numéricas finitas para construir el boxplot.
                      </p>
                    )}
                  </div>
                </div>

                {/* Scatter Plot */}
                {numericCols.length >= 2 && (
                  <div className="border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Gráfico de dispersión bivariado</h3>
                        <p className="text-xs text-slate-500">
                          Correlación de Pearson r ={' '}
                          <span className="font-mono font-semibold text-slate-900">
                            {scatterCorr.r !== null ? formatNumber(scatterCorr.r, 3) : 'N/A'}
                          </span>{' '}
                          (n = {scatterCorr.n} pares) · Nota: Correlación no implica causalidad.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={effectiveScatterX}
                          onChange={(e) => setScatterX(e.target.value)}
                          className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white max-w-[180px]"
                          aria-label="Eje X dispersión"
                        >
                          {numericCols.map((c) => (
                            <option key={c} value={c}>X: {c}</option>
                          ))}
                        </select>
                        <select
                          value={effectiveScatterY}
                          onChange={(e) => setScatterY(e.target.value)}
                          className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white max-w-[180px]"
                          aria-label="Eje Y dispersión"
                        >
                          {numericCols.map((c) => (
                            <option key={c} value={c}>Y: {c}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ top: 10, right: 16, bottom: 16, left: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            type="number"
                            dataKey="x"
                            name={effectiveScatterX}
                            tick={{ fontSize: 10, fill: '#475569' }}
                          />
                          <YAxis
                            type="number"
                            dataKey="y"
                            name={effectiveScatterY}
                            tick={{ fontSize: 10, fill: '#475569' }}
                          />
                          <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                          <Scatter name="Observaciones" data={scatterData} fill="#0B1F3A" />
                        </ScatterChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Pearson Correlation Matrix */}
                {corrMatrix && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Matriz de correlaciones de Pearson — cor(..., use = &quot;pairwise.complete.obs&quot;)
                        </h3>
                        <p className="text-xs text-slate-500">
                          Asociación lineal entre variables numéricas (hasta 10 columnas). No interpretes correlación como causalidad.
                        </p>
                      </div>
                    </div>
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="min-w-full text-[11px] tabular-nums">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="px-2.5 py-2 text-left font-semibold text-slate-700">Variable</th>
                            {corrMatrix.columns.map((col) => (
                              <th key={col} className="px-2.5 py-2 text-right font-semibold text-slate-700 max-w-[110px] truncate" title={col}>
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {corrMatrix.columns.map((rowCol) => (
                            <tr key={rowCol}>
                              <td className="px-2.5 py-2 font-medium text-slate-900 max-w-[140px] truncate" title={rowCol}>
                                {rowCol}
                              </td>
                              {corrMatrix.columns.map((col) => {
                                const r = corrMatrix.matrix[rowCol][col];
                                let bg = 'bg-white text-slate-700';
                                if (r !== null) {
                                  if (r >= 0.7) bg = 'bg-[#0B1F3A] text-white font-semibold';
                                  else if (r >= 0.35) bg = 'bg-blue-100 text-blue-950';
                                  else if (r <= -0.7) bg = 'bg-red-700 text-white font-semibold';
                                  else if (r <= -0.35) bg = 'bg-red-100 text-red-900';
                                }
                                return (
                                  <td key={col} className={`px-2.5 py-2 text-right font-mono ${bg}`}>
                                    {r !== null ? r.toFixed(3) : 'NA'}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <RFoundationBlock
                  title="Visualizaciones y correlación de Pearson"
                  rFunctions="hist(), boxplot(), cor()"
                  originNote="Calculado en navegador replicando exactamente la sintaxis del script R"
                  code={`hist(${tabMeta.rObj}[["${effectiveHistCol}"]], main = "${tabMeta.label}: ${effectiveHistCol}", xlab = "${effectiveHistCol}", ylab = "Frecuencia")
boxplot(${tabMeta.rObj}[["${effectiveBoxCol}"]], main = "${tabMeta.label}: ${effectiveBoxCol}", ylab = "${effectiveBoxCol}")
num_df <- ${tabMeta.rObj}[, sapply(${tabMeta.rObj}, is.numeric), drop = FALSE]
round(cor(num_df, use = "pairwise.complete.obs"), 3)`}
                />
              </div>
            )}
          </section>
        </>
      )}

      {/* Next Phase Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0B1F3A] shrink-0" />
            <h3 className="text-sm font-bold text-slate-900">
              Cierre de Fase 2 · Entendimiento de los datos
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            {datasets.publicidad || datasets.costos || datasets.ventas
              ? 'Exploración estructural, estadística descriptiva, cuantiles y gráficos calculados sobre las bases cargadas. Continúa a la integración y limpieza en Fase 3.'
              : 'Carga al menos una base para habilitar la preparación de datos.'}
          </p>
        </div>
        <button
          type="button"
          disabled={!datasets.publicidad && !datasets.costos && !datasets.ventas}
          onClick={onAdvancePhase3}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <span>Confirmar exploración y avanzar a Fase 3</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
};

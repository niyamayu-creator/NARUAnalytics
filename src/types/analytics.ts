export type CrispPhaseId =
  | 'phase1'
  | 'phase2'
  | 'phase3'
  | 'phase4'
  | 'phase5'
  | 'phase6';

export type DatasetKey = 'publicidad' | 'costos' | 'ventas';

export type DecisionAction = 'ESCALAR' | 'SOSTENER' | 'FRENAR';

export type ColumnType = 'numeric' | 'categorical' | 'date' | 'empty';

export interface ColumnProfile {
  name: string;
  originalName: string;
  type: ColumnType;
  rClass: string;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  isPII: boolean;
  piiReason?: string;
}

export interface ParsedDataset {
  key: DatasetKey;
  label: string;
  fileName: string;
  fileSize: number;
  loadedAt: string;
  isExcel: boolean;
  sheets: string[];
  selectedSheet?: string;
  /** Keep raw workbook sheets in memory so user can switch Excel sheets */
  sheetDataMap?: Record<string, { rows: Record<string, unknown>[]; columns: string[]; originalMap?: Record<string, string> }>;
  rows: Record<string, unknown>[];
  columns: string[];
  columnProfiles: ColumnProfile[];
  rowCount: number;
  colCount: number;
  duplicateCount: number;
  totalMissing: number;
}

export interface DescriptiveStatRow {
  variable: string;
  n: number;
  mean: number | null;
  median: number | null;
  sd: number | null;
  min: number | null;
  max: number | null;
  range: number | null;
  skew: number | null;
  kurtosis: number | null;
  cv: number | null;
  cvReason?: string;
  source: 'browser' | 'rstudio';
}

export interface FrequencyRow {
  category: string;
  count: number;
  relative: number;
  percent: number;
}

export interface QuantileRow {
  variable: string;
  q005: number | null;
  q01: number | null;
  q25: number | null;
  q50: number | null;
  q75: number | null;
  q99: number | null;
  q995: number | null;
}

export interface BoxplotStats {
  variable: string;
  n: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  iqr: number;
  lowerWhisker: number;
  upperWhisker: number;
  outliers: number[];
}

export interface RStudioArtifacts {
  inventario?: {
    fileName: string;
    rows: Record<string, unknown>[];
    columns: string[];
  };
  estructura?: {
    fileName: string;
    text: string;
  };
  descriptivosPublicidad?: {
    fileName: string;
    rows: DescriptiveStatRow[];
  };
  descriptivosCostos?: {
    fileName: string;
    rows: DescriptiveStatRow[];
  };
  descriptivosVentas?: {
    fileName: string;
    rows: DescriptiveStatRow[];
  };
}

export interface FinancialMapping {
  salesProductCol: string;
  salesChannelCol: string;
  salesStrategyCol: string;
  salesDateCol: string;
  salesGrossRevenueCol: string;
  salesNetReceivedCol: string;
  salesRefundAmountCol: string;
  salesStatusCol: string;
  salesRefundStatusValues: string[];
  salesCommissionCol: string;
  salesTaxCol: string;
  salesCurrencyCol: string;
  adCampaignCol: string;
  adSpendCol: string;
  adAttributedRevenueCol: string;
  adDateCol: string;
  costProductCol: string;
  costAmountCol: string;
  costPeriodCol: string;
}

export interface DecisionThresholds {
  frenarMax: number; // < 15
  escalarMin: number; // > 30
}

export interface DecisionMatrixRow {
  id: string;
  producto: string;
  canal: string;
  estrategia: string;
  periodo: string;
  ventasCount: number;
  reembolsosCount: number;
  ingresosBrutos: number | null;
  reembolsosMonto: number | null;
  ingresosNetos: number | null;
  comisiones: number | null;
  publicidad: number | null;
  costosOperativos: number | null;
  impuestos: number | null;
  costosTotales: number | null;
  utilidadNeta: number | null;
  margenNeto: number | null;
  roas: number | null;
  roi: number | null;
  isPartialProfitability: boolean;
  missingCostComponents: string[];
  accion: DecisionAction | 'Datos insuficientes';
}

export interface TreeNodeData {
  id: string | number;
  parentId?: string | number | null;
  rule: string;
  predictedClass: DecisionAction;
  n: number;
  probabilities: Record<DecisionAction, number>;
  isLeaf?: boolean;
  branchSide?: 'left' | 'right' | 'root';
}

export interface VariableImportanceRow {
  variable: string;
  importance: number;
}

export interface MultinomialCoeffRow {
  term: string;
  category: string;
  estimate: number;
  stdError?: number | null;
  oddsRatio?: number | null;
  pValue?: number | null;
}

export interface ModelPredictionRow {
  id: string;
  producto?: string;
  canal?: string;
  estrategia?: string;
  periodo?: string;
  actual?: DecisionAction;
  predicted: DecisionAction;
  probEscalar: number | null;
  probSostener: number | null;
  probFrenar: number | null;
}

export interface ConfusionMatrix3x3 {
  labels: DecisionAction[];
  matrix: Record<DecisionAction, Record<DecisionAction, number>>;
}

export interface ClassMetrics {
  category: DecisionAction;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  support: number;
}

export interface ModelEvaluationResult {
  modelKey: 'decision_tree' | 'multinomial_logistic';
  modelName: string;
  rFunction: string;
  fileName: string;
  importedAt: string;
  evaluatedCount: number;
  accuracy: number | null;
  macroPrecision: number | null;
  macroRecall: number | null;
  macroF1: number | null;
  classMetrics: ClassMetrics[];
  confusionMatrix?: ConfusionMatrix3x3;
  predictions: ModelPredictionRow[];
  // Decision tree specific
  predictorVariables: string[];
  targetVariable: string;
  trainCount?: number | null;
  testCount?: number | null;
  splitMethod?: string;
  treeNodes?: TreeNodeData[];
  treeRules?: string[];
  variableImportance?: VariableImportanceRow[];
  // Multinomial specific
  coefficients?: MultinomialCoeffRow[];
  interpretationNotes?: string[];
}

export interface GlobalFilters {
  producto: string;
  canal: string;
  estrategia: string;
  periodo: string;
}

export interface ComplianceChecklistItem {
  id: string;
  category: string;
  title: string;
  description: string;
  checked: boolean;
}

export interface ExpertSignOff {
  expertName: string;
  role: string;
  approvedAt: string;
  decisionStatus: 'Pendiente' | 'Aprobado con observaciones' | 'Aprobado para ciclo';
  notes: string;
}

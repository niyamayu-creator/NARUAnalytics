import {
  BoxplotStats,
  DescriptiveStatRow,
  FrequencyRow,
  QuantileRow,
} from '../types/analytics';

/**
 * Convierte valores diversos a número finito (soporta formatos con coma decimal o símbolos de moneda).
 */
export function toFiniteNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'boolean') return null;
  let str = String(val).trim();
  if (!str || str === 'NA' || str === 'NaN' || str === 'null' || str === '-') return null;

  // Quitar símbolos de moneda comunes y espacios
  str = str.replace(/[$€₡£\s]/g, '');

  // Si tiene coma y punto, determinar cuál es separador decimal
  if (str.includes(',') && str.includes('.')) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      // Formato 1.234,56
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato 1,234.56
      str = str.replace(/,/g, '');
    }
  } else if (str.includes(',') && !str.includes('.')) {
    // Si solo hay una coma y parece decimal (e.g. "29,19")
    const parts = str.split(',');
    if (parts.length === 2 && parts[1].length <= 6) {
      str = str.replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  }

  const parsed = Number(str);
  return Number.isFinite(parsed) ? parsed : null;
}

export function extractNumericSeries(
  rows: Record<string, unknown>[],
  column: string
): number[] {
  const result: number[] = [];
  for (const row of rows) {
    const n = toFiniteNumber(row[column]);
    if (n !== null) result.push(n);
  }
  return result;
}

/**
 * Función CV basada exactamente en el script del profesor:
 * CV <- function(var){
 *   var <- var[is.finite(var)]
 *   if(length(var) < 2) return(NA_real_)
 *   if(mean(var) <= 0 || any(var < 0)) return(NA_real_)
 *   (sd(var)/mean(var))*100
 * }
 */
export function computeRStyleCV(values: number[]): { cv: number | null; reason?: string } {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length < 2) {
    return { cv: null, reason: 'Menos de 2 observaciones válidas' };
  }
  const mean = finite.reduce((a, b) => a + b, 0) / finite.length;
  if (mean <= 0) {
    return { cv: null, reason: 'Media <= 0 (criterio del script R)' };
  }
  if (finite.some((v) => v < 0)) {
    return { cv: null, reason: 'Contiene valores negativos (criterio del script R)' };
  }
  const variance =
    finite.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (finite.length - 1);
  const sd = Math.sqrt(variance);
  return { cv: (sd / mean) * 100 };
}

/**
 * Cuantil compatible con R default (type = 7):
 * m = 1 - p; j = floor((n - 1) * p); g = (n - 1) * p - j
 */
export function rQuantile(sorted: number[], p: number): number | null {
  const n = sorted.length;
  if (n === 0) return null;
  if (n === 1) return sorted[0];
  const index = (n - 1) * p;
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  const weight = index - lo;
  return sorted[lo] * (1 - weight) + sorted[hi] * weight;
}

/**
 * Estadística descriptiva equivalente a psych::describe() + CV() del script de R.
 */
export function computeDescriptiveStats(
  rows: Record<string, unknown>[],
  numericColumns: string[]
): DescriptiveStatRow[] {
  return numericColumns.map((variable) => {
    const raw = extractNumericSeries(rows, variable);
    const n = raw.length;
    if (n === 0) {
      return {
        variable,
        n: 0,
        mean: null,
        median: null,
        sd: null,
        min: null,
        max: null,
        range: null,
        skew: null,
        kurtosis: null,
        cv: null,
        cvReason: 'Sin observaciones numéricas',
        source: 'browser',
      };
    }

    const sorted = [...raw].sort((a, b) => a - b);
    const mean = raw.reduce((a, b) => a + b, 0) / n;
    const median = rQuantile(sorted, 0.5);
    const min = sorted[0];
    const max = sorted[n - 1];
    const range = max - min;

    let sd: number | null = null;
    let skew: number | null = null;
    let kurtosis: number | null = null;

    if (n >= 2) {
      const variance = raw.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1);
      sd = Math.sqrt(variance);

      if (sd > 0 && n >= 3) {
        // psych::describe type = 3 skewness & excess kurtosis
        const m3 = raw.reduce((acc, v) => acc + Math.pow((v - mean) / sd!, 3), 0) / n;
        const m4 = raw.reduce((acc, v) => acc + Math.pow((v - mean) / sd!, 4), 0) / n;
        skew = m3;
        kurtosis = m4 - 3;
      } else if (sd === 0) {
        skew = 0;
        kurtosis = 0;
      }
    }

    const { cv, reason } = computeRStyleCV(raw);

    return {
      variable,
      n,
      mean,
      median,
      sd,
      min,
      max,
      range,
      skew,
      kurtosis,
      cv,
      cvReason: reason,
      source: 'browser',
    };
  });
}

export function computeQuantiles(
  rows: Record<string, unknown>[],
  numericColumns: string[]
): QuantileRow[] {
  return numericColumns.map((variable) => {
    const sorted = extractNumericSeries(rows, variable).sort((a, b) => a - b);
    return {
      variable,
      q005: rQuantile(sorted, 0.005),
      q01: rQuantile(sorted, 0.01),
      q25: rQuantile(sorted, 0.25),
      q50: rQuantile(sorted, 0.5),
      q75: rQuantile(sorted, 0.75),
      q99: rQuantile(sorted, 0.99),
      q995: rQuantile(sorted, 0.995),
    };
  });
}

export function computeFrequencies(
  rows: Record<string, unknown>[],
  column: string
): FrequencyRow[] {
  const counts = new Map<string, number>();
  let totalValid = 0;
  for (const row of rows) {
    const raw = row[column];
    if (raw === null || raw === undefined) continue;
    const str = String(raw).trim();
    if (!str || str === 'NA' || str === 'null') continue;
    counts.set(str, (counts.get(str) ?? 0) + 1);
    totalValid += 1;
  }

  if (totalValid === 0) return [];

  return Array.from(counts.entries())
    .map(([category, count]) => ({
      category,
      count,
      relative: count / totalValid,
      percent: (count / totalValid) * 100,
    }))
    .sort((a, b) => b.count - a.count);
}

export function computeHistogramBins(
  values: number[],
  customBins?: number
): Array<{ rangeLabel: string; binStart: number; binEnd: number; count: number }> {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return [];
  const min = Math.min(...finite);
  const max = Math.max(...finite);

  if (min === max) {
    return [
      {
        rangeLabel: formatShortNumber(min),
        binStart: min,
        binEnd: max,
        count: finite.length,
      },
    ];
  }

  // Regla de Sturges (por defecto en hist() de R)
  const k = customBins ?? Math.max(4, Math.min(18, Math.ceil(Math.log2(finite.length) + 1)));
  const width = (max - min) / k;

  const bins = Array.from({ length: k }, (_, i) => {
    const binStart = min + i * width;
    const binEnd = i === k - 1 ? max : min + (i + 1) * width;
    return {
      rangeLabel: `${formatShortNumber(binStart)}–${formatShortNumber(binEnd)}`,
      binStart,
      binEnd,
      count: 0,
    };
  });

  for (const v of finite) {
    let idx = Math.floor((v - min) / width);
    if (idx >= k) idx = k - 1;
    if (idx < 0) idx = 0;
    bins[idx].count += 1;
  }

  return bins;
}

export function computeBoxplotStats(
  rows: Record<string, unknown>[],
  variable: string
): BoxplotStats | null {
  const sorted = extractNumericSeries(rows, variable).sort((a, b) => a - b);
  if (sorted.length < 2) return null;

  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const q1 = rQuantile(sorted, 0.25)!;
  const median = rQuantile(sorted, 0.5)!;
  const q3 = rQuantile(sorted, 0.75)!;
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;

  const nonOutliers = sorted.filter((v) => v >= lowerFence && v <= upperFence);
  const lowerWhisker = nonOutliers.length > 0 ? nonOutliers[0] : min;
  const upperWhisker = nonOutliers.length > 0 ? nonOutliers[nonOutliers.length - 1] : max;
  const outliers = sorted.filter((v) => v < lowerFence || v > upperFence);

  return {
    variable,
    n: sorted.length,
    min,
    q1,
    median,
    q3,
    max,
    iqr,
    lowerWhisker,
    upperWhisker,
    outliers,
  };
}

/**
 * Correlación de Pearson equivalente a cor(df, use = "pairwise.complete.obs") en R.
 */
export function computePearsonCorrelation(
  rows: Record<string, unknown>[],
  colX: string,
  colY: string
): { r: number | null; n: number } {
  const pairs: Array<[number, number]> = [];
  for (const row of rows) {
    const x = toFiniteNumber(row[colX]);
    const y = toFiniteNumber(row[colY]);
    if (x !== null && y !== null) {
      pairs.push([x, y]);
    }
  }
  const n = pairs.length;
  if (n < 2) return { r: null, n };

  const meanX = pairs.reduce((s, p) => s + p[0], 0) / n;
  const meanY = pairs.reduce((s, p) => s + p[1], 0) / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const denom = Math.sqrt(denX * denY);
  if (denom === 0) return { r: null, n };
  return { r: num / denom, n };
}

export function computeCorrelationMatrix(
  rows: Record<string, unknown>[],
  numericColumns: string[]
): { columns: string[]; matrix: Record<string, Record<string, number | null>> } {
  const matrix: Record<string, Record<string, number | null>> = {};
  for (const c1 of numericColumns) {
    matrix[c1] = {};
    for (const c2 of numericColumns) {
      if (c1 === c2) {
        matrix[c1][c2] = 1;
      } else {
        const { r } = computePearsonCorrelation(rows, c1, c2);
        matrix[c1][c2] = r;
      }
    }
  }
  return { columns: numericColumns, matrix };
}

export function formatNumber(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return val.toLocaleString('es-CO', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatShortNumber(val: number): string {
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(1);
}

export function formatCurrencyUSD(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'Datos insuficientes';
  return `$${val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} USD`;
}

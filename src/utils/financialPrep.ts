import {
  DecisionAction,
  DecisionMatrixRow,
  DecisionThresholds,
  FinancialMapping,
  GlobalFilters,
  ParsedDataset,
} from '../types/analytics';
import { toFiniteNumber } from './stats';

export interface GlobalKPIResult {
  ingresosBrutos: number | null;
  ingresosNetos: number | null;
  utilidadNeta: number | null;
  margenNeto: number | null;
  inversionPublicitaria: number | null;
  roas: number | null;
  roi: number | null;
  numeroVentas: number | null;
  ticketPromedio: number | null;
  tasaReembolso: number | null;
  isPartialProfitability: boolean;
  missingComponents: string[];
}

export function normalizeDateToPeriod(val: unknown): string {
  if (val === null || val === undefined) return 'Sin periodo';
  if (typeof val === 'number' && val > 25000 && val < 80000) {
    // Excel serial date
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    }
  }
  const str = String(val).trim();
  if (!str) return 'Sin periodo';

  // YYYY-MM-DD...
  const isoMatch = str.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;

  // DD/MM/YYYY...
  const dmyMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmyMatch) {
    const mm = dmyMatch[2].padStart(2, '0');
    return `${dmyMatch[3]}-${mm}`;
  }

  return str.slice(0, 7);
}

/**
 * Sugiere automáticamente columnas reales existentes sin inventar nombres.
 */
export function buildDefaultMapping(
  publicidad: ParsedDataset | null,
  costos: ParsedDataset | null,
  ventas: ParsedDataset | null
): FinancialMapping {
  const vCols = ventas?.columns ?? [];
  const pCols = publicidad?.columns ?? [];
  const cCols = costos?.columns ?? [];

  const hasValues = (ds: ParsedDataset | null, col: string): boolean => {
    if (!ds || ds.rows.length === 0) return true;
    return ds.rows.some((r) => {
      const v = r[col];
      return v !== null && v !== undefined && String(v).trim() !== '';
    });
  };

  const findCol = (ds: ParsedDataset | null, cols: string[], patterns: RegExp[]): string => {
    for (const pat of patterns) {
      const match = cols.find((c) => pat.test(c) && hasValues(ds, c));
      if (match) return match;
    }
    return '';
  };

  return {
    salesProductCol: findCol(ventas, vCols, [/^nombre del producto$/i, /producto/i]),
    salesChannelCol: findCol(ventas, vCols, [/^origen de la venta$/i, /^origen$/i, /canal/i, /^forma de pago$/i, /^factura$/i]),
    salesStrategyCol: findCol(ventas, vCols, [/^tipo de venta$/i, /^oferta de upgrade$/i, /estrategia/i, /embudo/i]),
    salesDateCol: findCol(ventas, vCols, [/^fecha de venta$/i, /fecha/i]),
    salesGrossRevenueCol: findCol(ventas, vCols, [/^precio total convertido$/i, /^precio original$/i, /ingresos? brutos?/i, /facturaci[oó]n bruta/i]),
    salesNetReceivedCol: findCol(ventas, vCols, [/^facturaci[oó]n bruta$/i, /^precio de la oferta$/i, /valor.*recibido/i]),
    salesRefundAmountCol: findCol(ventas, vCols, [/reembolso/i, /devoluci[oó]n/i]),
    salesStatusCol: findCol(ventas, vCols, [/^estatus$/i, /^estado$/i, /status/i]),
    salesRefundStatusValues: ['Reembolsado', 'Refunded', 'Cancelado', 'Devuelto', 'Chargeback'],
    salesCommissionCol: findCol(ventas, vCols, [/comisi[oó]n/i, /tarifa/i]),
    salesTaxCol: findCol(ventas, vCols, [/impuesto/i, /iva/i, /tax/i]),
    salesCurrencyCol: findCol(ventas, vCols, [/^moneda en la que recibir/i, /^moneda de compra$/i, /moneda/i]),

    adCampaignCol: findCol(publicidad, pCols, [/^nombre de la campa[nñ]a$/i, /campa[nñ]a/i]),
    adSpendCol: findCol(publicidad, pCols, [/monto gastado/i, /inversi[oó]n/i, /gasto/i, /spend/i]),
    adAttributedRevenueCol: findCol(publicidad, pCols, [/reto reset/i, /valor de conversi[oó]n/i, /ingresos?/i]),
    adDateCol: findCol(publicidad, pCols, [/^inicio del informe$/i, /fecha/i]),

    costProductCol: findCol(costos, cCols, [/producto/i, /categor[ií]a/i, /concepto/i, /descripci[oó]n/i, /rubro/i]),
    costAmountCol: findCol(costos, cCols, [/prorrate/i, /monto/i, /costo/i, /gasto/i, /total/i, /valor/i, /importe/i, /usd/i, /mensual/i]),
    costPeriodCol: findCol(costos, cCols, [/periodo/i, /mes/i, /fecha/i]),
  };
}

export function classifyByMargin(
  margenNeto: number | null,
  thresholds: DecisionThresholds
): DecisionAction | 'Datos insuficientes' {
  if (margenNeto === null || !Number.isFinite(margenNeto)) return 'Datos insuficientes';
  if (margenNeto < thresholds.frenarMax) return 'FRENAR';
  if (margenNeto > thresholds.escalarMin) return 'ESCALAR';
  return 'SOSTENER';
}

export function computeCommonColumns(
  publicidad: ParsedDataset | null,
  costos: ParsedDataset | null,
  ventas: ParsedDataset | null
) {
  const pubCols = publicidad?.columns ?? [];
  const costCols = costos?.columns ?? [];
  const ventCols = ventas?.columns ?? [];

  return {
    pubVsVentas: pubCols.filter((c) => ventCols.includes(c)),
    costosVsVentas: costCols.filter((c) => ventCols.includes(c)),
    pubVsCostos: pubCols.filter((c) => costCols.includes(c)),
  };
}

function inferCampaignProduct(campaignName: string, knownProducts: string[]): string | null {
  const normCamp = campaignName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  for (const prod of knownProducts) {
    const normProd = prod
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (normCamp.includes(normProd)) {
      return prod;
    }
  }
  return null;
}

export function buildDecisionMatrix(
  publicidad: ParsedDataset | null,
  costos: ParsedDataset | null,
  ventas: ParsedDataset | null,
  mapping: FinancialMapping,
  thresholds: DecisionThresholds,
  filters: GlobalFilters
): {
  rows: DecisionMatrixRow[];
  kpis: GlobalKPIResult;
  integrationWarnings: string[];
  availableFilters: {
    productos: string[];
    canales: string[];
    estrategias: string[];
    periodos: string[];
  };
} {
  const integrationWarnings: string[] = [];

  if (!ventas || ventas.rows.length === 0) {
    return {
      rows: [],
      kpis: {
        ingresosBrutos: null,
        ingresosNetos: null,
        utilidadNeta: null,
        margenNeto: null,
        inversionPublicitaria: publicidad && mapping.adSpendCol
          ? publicidad.rows.reduce((s, r) => s + (toFiniteNumber(r[mapping.adSpendCol]) ?? 0), 0)
          : null,
        roas: null,
        roi: null,
        numeroVentas: null,
        ticketPromedio: null,
        tasaReembolso: null,
        isPartialProfitability: true,
        missingComponents: ['Base de ventas no cargada'],
      },
      integrationWarnings: ['Se requiere cargar la base de Histórico de ventas para construir la matriz y los indicadores comerciales.'],
      availableFilters: { productos: [], canales: [], estrategias: [], periodos: [] },
    };
  }

  // Verificar si existen columnas clave
  const hasProd = Boolean(mapping.salesProductCol);
  const hasChan = Boolean(mapping.salesChannelCol);
  const hasStrat = Boolean(mapping.salesStrategyCol);
  const hasDate = Boolean(mapping.salesDateCol);

  if (!hasProd || !hasChan || !hasStrat || !hasDate) {
    integrationWarnings.push(
      'Faltan columnas mapeadas para completar la unidad exacta PRODUCTO × CANAL × ESTRATEGIA × PERIODO; las dimensiones no disponibles se agrupan como "No especificado".'
    );
  }

  // Agrupar ventas
  interface GroupAcc {
    producto: string;
    canal: string;
    estrategia: string;
    periodo: string;
    ventasCount: number;
    reembolsosCount: number;
    ingresosBrutos: number;
    hasGrossCol: boolean;
    reembolsosMonto: number;
    hasRefundCol: boolean;
    comisiones: number;
    hasCommissionCol: boolean;
    impuestos: number;
    hasTaxCol: boolean;
    netReceivedSum: number;
    hasNetReceivedCol: boolean;
  }

  const groups = new Map<string, GroupAcc>();
  const allProducts = new Set<string>();
  const allChannels = new Set<string>();
  const allStrategies = new Set<string>();
  const allPeriods = new Set<string>();

  for (const row of ventas.rows) {
    const producto = hasProd ? String(row[mapping.salesProductCol] ?? 'Sin producto').trim() || 'Sin producto' : 'No especificado';
    const canal = hasChan ? String(row[mapping.salesChannelCol] ?? 'Sin canal').trim() || 'Sin canal' : 'No especificado';
    const estrategia = hasStrat ? String(row[mapping.salesStrategyCol] ?? 'Sin estrategia').trim() || 'Sin estrategia' : 'No especificado';
    const periodo = hasDate ? normalizeDateToPeriod(row[mapping.salesDateCol]) : 'Sin periodo';

    allProducts.add(producto);
    allChannels.add(canal);
    allStrategies.add(estrategia);
    allPeriods.add(periodo);

    if (filters.producto !== 'ALL' && producto !== filters.producto) continue;
    if (filters.canal !== 'ALL' && canal !== filters.canal) continue;
    if (filters.estrategia !== 'ALL' && estrategia !== filters.estrategia) continue;
    if (filters.periodo !== 'ALL' && periodo !== filters.periodo) continue;

    const key = `${producto}|||${canal}|||${estrategia}|||${periodo}`;
    let acc = groups.get(key);
    if (!acc) {
      acc = {
        producto,
        canal,
        estrategia,
        periodo,
        ventasCount: 0,
        reembolsosCount: 0,
        ingresosBrutos: 0,
        hasGrossCol: Boolean(mapping.salesGrossRevenueCol),
        reembolsosMonto: 0,
        hasRefundCol: Boolean(mapping.salesRefundAmountCol),
        comisiones: 0,
        hasCommissionCol: Boolean(mapping.salesCommissionCol),
        impuestos: 0,
        hasTaxCol: Boolean(mapping.salesTaxCol && mapping.salesTaxCol !== '__INCLUDED__'),
        netReceivedSum: 0,
        hasNetReceivedCol: Boolean(mapping.salesNetReceivedCol),
      };
      groups.set(key, acc);
    }

    const statusStr = mapping.salesStatusCol ? String(row[mapping.salesStatusCol] ?? '').trim().toLowerCase() : '';
    const isRefunded = mapping.salesRefundStatusValues.some((v) => statusStr.includes(v.toLowerCase()));

    acc.ventasCount += 1;
    if (isRefunded) acc.reembolsosCount += 1;

    const gross = mapping.salesGrossRevenueCol ? toFiniteNumber(row[mapping.salesGrossRevenueCol]) : null;
    if (gross !== null) acc.ingresosBrutos += gross;

    const netRec = mapping.salesNetReceivedCol ? toFiniteNumber(row[mapping.salesNetReceivedCol]) : null;
    if (netRec !== null) acc.netReceivedSum += netRec;

    const refAmt = mapping.salesRefundAmountCol ? toFiniteNumber(row[mapping.salesRefundAmountCol]) : null;
    if (refAmt !== null) acc.reembolsosMonto += refAmt;
    else if (isRefunded && gross !== null) acc.reembolsosMonto += gross;

    const comm = mapping.salesCommissionCol ? toFiniteNumber(row[mapping.salesCommissionCol]) : null;
    if (comm !== null) acc.comisiones += comm;

    const tax =
      mapping.salesTaxCol && mapping.salesTaxCol !== '__INCLUDED__'
        ? toFiniteNumber(row[mapping.salesTaxCol])
        : null;
    if (tax !== null) acc.impuestos += tax;
  }

  // Publicidad: verificar gasto total e ingresos atribuidos
  let totalAdSpend: number | null = null;
  let totalAttributedRev: number | null = null;
  const adSpendByProduct = new Map<string, number>();
  let unattributedAdSpend = 0;

  if (publicidad && publicidad.rows.length > 0 && mapping.adSpendCol) {
    totalAdSpend = 0;
    if (mapping.adAttributedRevenueCol) totalAttributedRev = 0;
    const prodList = Array.from(allProducts);

    for (const adRow of publicidad.rows) {
      const adPeriod = mapping.adDateCol ? normalizeDateToPeriod(adRow[mapping.adDateCol]) : 'Sin periodo';
      if (filters.periodo !== 'ALL' && adPeriod !== 'Sin periodo' && adPeriod !== filters.periodo) continue;

      const spend = toFiniteNumber(adRow[mapping.adSpendCol]) ?? 0;
      totalAdSpend += spend;

      if (mapping.adAttributedRevenueCol) {
        totalAttributedRev = (totalAttributedRev ?? 0) + (toFiniteNumber(adRow[mapping.adAttributedRevenueCol]) ?? 0);
      }

      const campName = mapping.adCampaignCol ? String(adRow[mapping.adCampaignCol] ?? '') : '';
      const matchedProd = inferCampaignProduct(campName, prodList);
      if (matchedProd) {
        adSpendByProduct.set(matchedProd, (adSpendByProduct.get(matchedProd) ?? 0) + spend);
      } else {
        unattributedAdSpend += spend;
      }
    }

    if (unattributedAdSpend > 0) {
      integrationWarnings.push(
        `Publicidad incluye $${unattributedAdSpend.toFixed(2)} USD en campañas generales (ej. tráfico frío/tibio de lanzamiento) sin producto único en el nombre; se prorratea proporcionalmente por ingresos o se reporta a nivel global.`
      );
    }
  } else {
    integrationWarnings.push('Base de Publicidad no cargada o sin columna de gasto mapeada: no se puede descontar la inversión publicitaria real.');
  }

  // Costos operativos
  let totalOpCosts: number | null = null;
  const opCostByProduct = new Map<string, number>();
  let unattributedOpCosts = 0;

  if (costos && costos.rows.length > 0 && mapping.costAmountCol) {
    totalOpCosts = 0;
    const prodList = Array.from(allProducts);

    for (const cRow of costos.rows) {
      const amt = toFiniteNumber(cRow[mapping.costAmountCol]);
      if (amt === null) continue;
      const cPeriod = mapping.costPeriodCol ? normalizeDateToPeriod(cRow[mapping.costPeriodCol]) : 'Sin periodo';
      if (filters.periodo !== 'ALL' && cPeriod !== 'Sin periodo' && cPeriod !== filters.periodo) continue;

      totalOpCosts += amt;
      const cProdRaw = mapping.costProductCol ? String(cRow[mapping.costProductCol] ?? '').trim() : '';
      const matched = prodList.find((p) => p.toLowerCase() === cProdRaw.toLowerCase());
      if (matched) {
        opCostByProduct.set(matched, (opCostByProduct.get(matched) ?? 0) + amt);
      } else {
        unattributedOpCosts += amt;
      }
    }
  } else {
    integrationWarnings.push('Base de Costos operativos (Excel) pendiente de cargar: la utilidad neta real requiere los costos operativos prorrateados.');
  }

  const totalFilteredGross = Array.from(groups.values()).reduce((s, g) => s + g.ingresosBrutos, 0);

  // Construir filas de la matriz de decisión
  const rows: DecisionMatrixRow[] = Array.from(groups.entries()).map(([key, g]) => {
    const missingCostComponents: string[] = [];
    const ingresosBrutos = g.hasGrossCol ? g.ingresosBrutos : null;
    const reembolsosMonto = g.hasRefundCol || g.reembolsosCount > 0 ? g.reembolsosMonto : 0;
    const ingresosNetos = ingresosBrutos !== null ? ingresosBrutos - reembolsosMonto : null;

    // Comisiones: si hay columna explícita se usa; si no, si existe Valor recibido y Facturación bruta, no asumimos 0 sin avisar
    let comisiones: number | null = null;
    if (g.hasCommissionCol) {
      comisiones = g.comisiones;
    } else if (g.hasGrossCol && g.hasNetReceivedCol && g.ingresosBrutos >= g.netReceivedSum) {
      comisiones = g.ingresosBrutos - g.netReceivedSum;
    } else {
      missingCostComponents.push('Comisiones de pasarela');
    }

    // Publicidad prorrateada por producto + parte proporcional de campañas generales si existen
    let publicidadGroup: number | null = null;
    if (totalAdSpend !== null) {
      const productShare =
        totalFilteredGross > 0 && ingresosBrutos !== null ? ingresosBrutos / totalFilteredGross : 0;
      // Si el grupo pertenece a un producto con campañas directas, prorratear dentro de ese producto + campañas generales
      const directProdAd = adSpendByProduct.get(g.producto) ?? 0;
      const prodGross = Array.from(groups.values())
        .filter((x) => x.producto === g.producto)
        .reduce((s, x) => s + x.ingresosBrutos, 0);
      const withinProdShare = prodGross > 0 && ingresosBrutos !== null ? ingresosBrutos / prodGross : 0;
      publicidadGroup = directProdAd * withinProdShare + unattributedAdSpend * productShare;
    } else {
      missingCostComponents.push('Inversión publicitaria');
    }

    // Costos operativos
    let costosOpGroup: number | null = null;
    if (totalOpCosts !== null) {
      const share = totalFilteredGross > 0 && ingresosBrutos !== null ? ingresosBrutos / totalFilteredGross : 0;
      const directOp = opCostByProduct.get(g.producto) ?? 0;
      const prodGross = Array.from(groups.values())
        .filter((x) => x.producto === g.producto)
        .reduce((s, x) => s + x.ingresosBrutos, 0);
      const withinProdShare = prodGross > 0 && ingresosBrutos !== null ? ingresosBrutos / prodGross : 0;
      costosOpGroup = directOp * withinProdShare + unattributedOpCosts * share;
    } else {
      missingCostComponents.push('Costos operativos prorrateados');
    }

    let impuestos: number | null = null;
    if (mapping.salesTaxCol === '__INCLUDED__') {
      impuestos = 0;
    } else if (g.hasTaxCol) {
      impuestos = g.impuestos;
    } else {
      missingCostComponents.push('Impuestos');
    }

    // No considerar un costo faltante como cero para reportar rentabilidad neta real;
    // calculamos utilidad disponible y marcamos isPartialProfitability si faltan componentes
    const isPartialProfitability = missingCostComponents.length > 0;
    const knownCosts =
      (comisiones ?? 0) + (publicidadGroup ?? 0) + (costosOpGroup ?? 0) + (impuestos ?? 0);
    const hasAnyCost = comisiones !== null || publicidadGroup !== null || costosOpGroup !== null || impuestos !== null;
    const costosTotales = hasAnyCost ? knownCosts : null;
    const utilidadNeta =
      ingresosNetos !== null && costosTotales !== null ? ingresosNetos - costosTotales : null;
    const margenNeto =
      utilidadNeta !== null && ingresosBrutos !== null && ingresosBrutos > 0
        ? (utilidadNeta / ingresosBrutos) * 100
        : null;
    const roi =
      utilidadNeta !== null && costosTotales !== null && costosTotales > 0
        ? (utilidadNeta / costosTotales) * 100
        : null;
    const roas =
      publicidadGroup !== null && publicidadGroup > 0 && ingresosBrutos !== null
        ? ingresosBrutos / publicidadGroup
        : null;

    const accion = classifyByMargin(margenNeto, thresholds);

    return {
      id: key,
      producto: g.producto,
      canal: g.canal,
      estrategia: g.estrategia,
      periodo: g.periodo,
      ventasCount: g.ventasCount,
      reembolsosCount: g.reembolsosCount,
      ingresosBrutos,
      reembolsosMonto,
      ingresosNetos,
      comisiones,
      publicidad: publicidadGroup,
      costosOperativos: costosOpGroup,
      impuestos,
      costosTotales,
      utilidadNeta,
      margenNeto,
      roas,
      roi,
      isPartialProfitability,
      missingCostComponents,
      accion,
    };
  });

  // KPIs globales consolidados (calculados solo cuando existen datos)
  const totalVentas = rows.reduce((s, r) => s + r.ventasCount, 0);
  const totalReembolsosCount = rows.reduce((s, r) => s + r.reembolsosCount, 0);
  const ingresosBrutosTotal = mapping.salesGrossRevenueCol
    ? rows.reduce((s, r) => s + (r.ingresosBrutos ?? 0), 0)
    : null;
  const ingresosNetosTotal =
    ingresosBrutosTotal !== null
      ? rows.reduce((s, r) => s + (r.ingresosNetos ?? 0), 0)
      : null;

  const missingGlobal: string[] = [];
  if (!mapping.salesCommissionCol && !mapping.salesNetReceivedCol) missingGlobal.push('Comisiones');
  if (totalAdSpend === null) missingGlobal.push('Publicidad');
  if (totalOpCosts === null) missingGlobal.push('Costos operativos prorrateados');
  if (!mapping.salesTaxCol) missingGlobal.push('Impuestos');

  // Para KPIs globales de utilidad neta / margen neto / ROI:
  // Si faltan componentes críticos (ej. costos operativos), podemos mostrar utilidad parcial en Fase 3
  // y en Fase 1 mostrar "Datos insuficientes" para Utilidad neta / Margen neto / ROI si no hay costos completos,
  // O mostrar si hay al menos costos de ventas + publicidad? Revisemos la instrucción:
  // "Los indicadores deben calcularse únicamente cuando existan los datos necesarios."
  // "Si un indicador no puede calcularse, muestra 'Datos insuficientes'."
  // "Si no están disponibles todos los componentes necesarios, identifica el indicador como rentabilidad parcial y no como rentabilidad neta real."
  const hasFullCostStructure = totalAdSpend !== null && totalOpCosts !== null;
  const totalComisiones = rows.reduce((s, r) => s + (r.comisiones ?? 0), 0);
  const totalImpuestos = rows.reduce((s, r) => s + (r.impuestos ?? 0), 0);
  const hasAnyCostGlobal =
    totalComisiones > 0 || totalAdSpend !== null || totalOpCosts !== null || totalImpuestos > 0;
  const totalKnownCosts =
    totalComisiones + (totalAdSpend ?? 0) + (totalOpCosts ?? 0) + totalImpuestos;

  const utilidadNetaGlobal =
    ingresosNetosTotal !== null && hasAnyCostGlobal
      ? ingresosNetosTotal - totalKnownCosts
      : null;
  const margenNetoGlobal =
    utilidadNetaGlobal !== null && ingresosBrutosTotal !== null && ingresosBrutosTotal > 0
      ? (utilidadNetaGlobal / ingresosBrutosTotal) * 100
      : null;
  const roiGlobal =
    utilidadNetaGlobal !== null && totalKnownCosts > 0
      ? (utilidadNetaGlobal / totalKnownCosts) * 100
      : null;

  const roasGlobal =
    totalAdSpend !== null && totalAdSpend > 0
      ? totalAttributedRev !== null
        ? totalAttributedRev / totalAdSpend
        : ingresosBrutosTotal !== null
          ? ingresosBrutosTotal / totalAdSpend
          : null
      : null;

  return {
    rows: rows.sort((a, b) => (b.ingresosBrutos ?? 0) - (a.ingresosBrutos ?? 0)),
    kpis: {
      ingresosBrutos: ingresosBrutosTotal,
      ingresosNetos: ingresosNetosTotal,
      utilidadNeta: utilidadNetaGlobal,
      margenNeto: margenNetoGlobal,
      inversionPublicitaria: totalAdSpend,
      roas: roasGlobal,
      roi: roiGlobal,
      numeroVentas: totalVentas > 0 ? totalVentas : null,
      ticketPromedio:
        ingresosBrutosTotal !== null && totalVentas > 0
          ? ingresosBrutosTotal / totalVentas
          : null,
      tasaReembolso:
        totalVentas > 0 ? (totalReembolsosCount / totalVentas) * 100 : null,
      isPartialProfitability: !hasFullCostStructure || missingGlobal.length > 0,
      missingComponents: missingGlobal,
    },
    integrationWarnings,
    availableFilters: {
      productos: Array.from(allProducts).sort(),
      canales: Array.from(allChannels).sort(),
      estrategias: Array.from(allStrategies).sort(),
      periodos: Array.from(allPeriods).sort(),
    },
  };
}

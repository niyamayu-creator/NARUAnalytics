/**
 * Utilidad de detección y anonimización de datos personales (Ley 1581 de 2012 - Colombia).
 * Garantiza que nombres de clientes, correos, teléfonos, documentos y direcciones
 * nunca se expongan en tablas, gráficos de frecuencias ni predictores de ML.
 */

const PII_EXACT_OR_SUBSTRING: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /^(nombre|cliente|comprador|suscriptor|usuario)$/i, reason: 'Nombre de titular (Dato personal)' },
  { pattern: /^documento(\s+del\s+productor)?$/i, reason: 'Documento de identidad' },
  { pattern: /(c[eé]dula|dni|pasaporte|nit|identificaci[oó]n)/i, reason: 'Documento de identidad' },
  { pattern: /(e-?mail|correo)/i, reason: 'Correo electrónico' },
  { pattern: /(tel[eé]fono|celular|m[oó]vil|whatsapp)/i, reason: 'Número telefónico' },
  { pattern: /(direcci[oó]n|domicilio|calle|apartamento|apto\.?|piso|casa|c[oó]digo\s*postal)/i, reason: 'Dirección física / localización exacta' },
  { pattern: /(instagram|facebook_id|twitter|red\s*social)/i, reason: 'Perfil o identificador social' },
  { pattern: /^(clave|c[oó]digo\s*del\s*suscriptor\(a\)|factura)$/i, reason: 'Identificador individual de transacción/suscriptor' },
];

const SAFE_BUSINESS_COLUMNS = new Set([
  'nombre del producto',
  'nombre de la campaña',
  'nombre del productor',
  'nombre del afiliado',
  'seguimientos de instagram',
]);

export function detectPII(columnName: string): { isPII: boolean; reason?: string } {
  const normalized = columnName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (SAFE_BUSINESS_COLUMNS.has(normalized)) {
    return { isPII: false };
  }
  for (const rule of PII_EXACT_OR_SUBSTRING) {
    if (rule.pattern.test(normalized)) {
      return { isPII: true, reason: rule.reason };
    }
  }
  return { isPII: false };
}

export function maskPIIValue(value: unknown, columnName: string): string {
  if (value === null || value === undefined || String(value).trim() === '') {
    return '—';
  }
  const str = String(value).trim();
  const lower = columnName.toLowerCase();
  if (lower.includes('mail') || lower.includes('correo')) {
    const parts = str.split('@');
    if (parts.length === 2) {
      return `***@${parts[1]}`;
    }
    return '[Correo anonimizado]';
  }
  if (lower.includes('documento') || lower.includes('tel') || lower.includes('celular')) {
    return '[Dato protegido · Ley 1581]';
  }
  if (lower.includes('direcci') || lower.includes('apto') || lower.includes('postal')) {
    return '[Dirección anonimizada]';
  }
  return '[Titular anonimizado]';
}

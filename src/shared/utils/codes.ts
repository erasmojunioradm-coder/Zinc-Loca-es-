/**
 * Gerador de códigos internos, códigos de barras (EAN-13 com dígito verificador)
 * e payloads de etiqueta QR do ZiNC.
 */

export function generateInternalCode(prefix: string, sequence: number): string {
  const clean = prefix
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4);
  return `${clean || 'ITM'}-${String(Math.max(1, Math.trunc(sequence))).padStart(4, '0')}`;
}

/** Calcula dígito verificador EAN-13 para 12 dígitos numéricos. */
export function computeEan13CheckDigit(first12Digits: string): string {
  if (!/^\d{12}$/.test(first12Digits)) {
    throw new Error('EAN-13 requer exatamente 12 dígitos base.');
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const n = Number(first12Digits[i]);
    sum += i % 2 === 0 ? n : n * 3;
  }
  return String((10 - (sum % 10)) % 10);
}

/** Gera código de barras EAN-13 interno (prefixo 200 = uso interno loja). */
export function generateInternalEan13(sequence: number): string {
  const body = String(Math.max(1, Math.trunc(sequence))).padStart(9, '0').slice(-9);
  const base12 = `200${body}`;
  return `${base12}${computeEan13CheckDigit(base12)}`;
}

/** Gera string de payload para QR Code de etiqueta patrimonial. */
export function generateAssetQrPayload(entity: 'produto' | 'unidade' | 'kit' | 'locacao', code: string): string {
  return `ZINC:${entity.toUpperCase()}:${code.trim().toUpperCase()}`;
}

/** Gera UUID v4 seguro em navegador e Node. */
export function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

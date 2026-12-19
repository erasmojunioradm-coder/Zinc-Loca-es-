/**
 * Utilitários financeiros do ZiNC.
 * REGRA DE OURO: todo valor monetário é inteiro em CENTAVOS.
 * Percentuais usam até 2 casas decimais, com arredondamento comercial half-up.
 */

export type Cents = number;

function assertIntegerCents(value: number, label = 'valor'): Cents {
  if (!Number.isFinite(value)) {
    throw new Error(`Valor monetário inválido (${label}).`);
  }
  return Math.round(value);
}

/** Soma segura de valores em centavos. */
export function sumCents(...values: Cents[]): Cents {
  let total = 0;
  for (const v of values) {
    total += assertIntegerCents(v, 'soma');
  }
  return total;
}

/** Multiplica valor unitário em centavos por quantidade (arredondamento half-up). */
export function multiplyCents(unitCents: Cents, quantity: number): Cents {
  const safeUnit = assertIntegerCents(unitCents, 'unitário');
  if (!Number.isFinite(quantity)) {
    throw new Error('Quantidade inválida para cálculo financeiro.');
  }
  return roundHalfUp(safeUnit * quantity);
}

/** Arredondamento comercial (metade para longe de zero). */
export function roundHalfUp(value: number): number {
  const sign = value < 0 ? -1 : 1;
  return sign * Math.floor(Math.abs(value) + 0.5 + Number.EPSILON);
}

/**
 * Aplica um percentual (ex.: 12.5 para 12,50%) sobre centavos.
 * Retorna o valor correspondente em centavos inteiros.
 */
export function percentageOfCents(baseCents: Cents, percent: number): Cents {
  const safeBase = assertIntegerCents(baseCents, 'base');
  if (!Number.isFinite(percent)) {
    throw new Error('Percentual inválido.');
  }
  // Converte percentual para pontos base (centésimos de %) evitando imprecisão binária
  const basisPoints = roundHalfUp(percent * 100);
  return roundHalfUp((safeBase * basisPoints) / 10000);
}

/** Formata centavos para exibição brasileira (ex.: "R$ 1.234,56"). */
export function formatBRL(cents: Cents, options?: { withSymbol?: boolean }): string {
  const safeCents = assertIntegerCents(cents, 'formatação');
  const withSymbol = options?.withSymbol ?? true;
  const formatted = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeCents / 100);
  return withSymbol ? `R$ ${formatted}` : formatted;
}

/**
 * Lê texto monetário brasileiro (ex.: "1.234,56", "R$ 89,9", "100") e retorna centavos inteiros.
 * Retorna null se o texto não representar um número válido.
 */
export function parseBRLToCents(input: string): Cents | null {
  if (typeof input !== 'string') return null;
  const cleaned = input.replace(/R\$/gi, '').replace(/\s+/g, '').trim();
  if (!cleaned) return null;

  const isNegative = cleaned.startsWith('-');
  const unsigned = cleaned.replace(/^[+-]/, '');

  // Aceita "1.234,56", "1234,56", "1234.56" ou "1234"
  let normalized: string;
  if (unsigned.includes(',')) {
    normalized = unsigned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(unsigned)) {
    normalized = unsigned.replace(/\./g, '');
  } else {
    normalized = unsigned;
  }

  if (!/^\d+(\.\d{1,4})?$/.test(normalized)) return null;
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) return null;

  const cents = roundHalfUp(numeric * 100);
  return isNegative ? -cents : cents;
}

/** Divide um total em centavos em N parcelas, colocando eventual resto na 1ª parcela. */
export function splitInstallmentsCents(totalCents: Cents, count: number): Cents[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error('Número de parcelas deve ser inteiro maior que zero.');
  }
  const safeTotal = assertIntegerCents(totalCents, 'parcelamento');
  const base = Math.trunc(safeTotal / count);
  const remainder = safeTotal - base * count;
  return Array.from({ length: count }, (_, idx) => (idx === 0 ? base + remainder : base));
}

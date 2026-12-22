/**
 * Utilitário único de validação de chave Pix e geração de BR Code EMV com CRC-16 CCITT-FALSE.
 */

export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'phone' | 'evp';

export type PixKeyValidationResult =
  | {
      valid: true;
      type: PixKeyType;
      label: string;
      normalized: string;
    }
  | {
      valid: false;
      reason: string;
    };

export type PixBrCodeResult =
  | {
      ok: true;
      payload: string;
      keyType: PixKeyType;
      keyLabel: string;
      normalizedKey: string;
      merchantName: string;
      merchantCity: string;
    }
  | {
      ok: false;
      error: string;
    };

/** Calcula CRC-16 CCITT-FALSE para BR Code Pix válido. */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits)) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i += 1) sum += Number(digits[i]) * (10 - i);
  let check1 = (sum * 10) % 11;
  if (check1 === 10) check1 = 0;
  if (check1 !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i += 1) sum += Number(digits[i]) * (11 - i);
  let check2 = (sum * 10) % 11;
  if (check2 === 10) check2 = 0;
  return check2 === Number(digits[10]);
}

function isValidCnpj(digits: string): boolean {
  if (!/^\d{14}$/.test(digits)) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;
  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(digits[i]) * weights1[i];
  const rem1 = sum % 11;
  const check1 = rem1 < 2 ? 0 : 11 - rem1;
  if (check1 !== Number(digits[12])) return false;

  sum = 0;
  for (let i = 0; i < 13; i += 1) sum += Number(digits[i]) * weights2[i];
  const rem2 = sum % 11;
  const check2 = rem2 < 2 ? 0 : 11 - rem2;
  return check2 === Number(digits[13]);
}

export function validateAndNormalizePixKey(rawKey: string): PixKeyValidationResult {
  const trimmed = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!trimmed) {
    return {
      valid: false,
      reason: 'Nenhuma chave Pix cadastrada. Cadastre uma chave Pix em Administração → Empresa.',
    };
  }

  // 1. Telefone internacional (padrão Pix exige +55 para Brasil)
  if (trimmed.startsWith('+')) {
    const compact = trimmed.replace(/[\s()-]/g, '');
    if (/^\+55[1-9]{2}9?\d{8}$/.test(compact)) {
      return {
        valid: true,
        type: 'phone',
        label: 'Telefone (+55)',
        normalized: compact,
      };
    }
    return {
      valid: false,
      reason: 'Telefone Pix inválido. Use +55 seguido do DDD e número (ex.: +5511999998888).',
    };
  }

  // 2. E-mail
  if (trimmed.includes('@')) {
    const lower = trimmed.toLowerCase();
    if (lower.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lower)) {
      return {
        valid: true,
        type: 'email',
        label: 'E-mail',
        normalized: lower,
      };
    }
    return {
      valid: false,
      reason: 'E-mail Pix inválido. Confira o endereço digitado.',
    };
  }

  // 3. Chave aleatória (EVP / UUID)
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return {
      valid: true,
      type: 'evp',
      label: 'Chave aleatória',
      normalized: trimmed.toLowerCase(),
    };
  }

  // 4. CPF formatado explicitamente (000.000.000-00)
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    if (isValidCpf(digits)) {
      return { valid: true, type: 'cpf', label: 'CPF', normalized: digits };
    }
    return { valid: false, reason: 'CPF informado na chave Pix é inválido.' };
  }

  // 5. CNPJ formatado ou 14 dígitos
  if (/^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(trimmed) || /^\d{14}$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    if (isValidCnpj(digits)) {
      return { valid: true, type: 'cnpj', label: 'CNPJ', normalized: digits };
    }
    return { valid: false, reason: 'CNPJ informado na chave Pix é inválido.' };
  }

  // 6. Telefone digitado sem +55 (com parênteses/espaços/hífen ou 10 dígitos)
  if (/^[\d\s()-]+$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    const hasPhonePunctuation = /[()\s]/.test(trimmed);
    if (!hasPhonePunctuation && digits.length === 11) {
      if (isValidCpf(digits)) {
        return { valid: true, type: 'cpf', label: 'CPF', normalized: digits };
      }
      return {
        valid: false,
        reason: 'CPF inválido ou telefone sem +55. Para telefone, informe +55 antes do DDD (ex.: +5511999998888).',
      };
    }
    if (digits.length === 10 || digits.length === 11 || (digits.startsWith('55') && (digits.length === 12 || digits.length === 13))) {
      return {
        valid: false,
        reason: 'Chave Pix de telefone deve começar com +55 (ex.: +5511999998888).',
      };
    }
  }

  return {
    valid: false,
    reason: 'Chave Pix inválida. Informe CPF, CNPJ, e-mail, telefone com +55 ou chave aleatória (UUID).',
  };
}

export function sanitizePixText(raw: string | undefined, maxLen: number, fallback: string): string {
  const clean = (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 &.,/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, maxLen)
    .trim();
  return clean || fallback.slice(0, maxLen);
}

export function resolveMerchantCity(cidade?: string, endereco?: string): string {
  if (cidade && cidade.trim()) {
    return sanitizePixText(cidade, 15, 'BRASIL');
  }
  if (endereco) {
    // Tenta extrair cidade de padrões como "... · São Paulo/SP" ou "... - Campinas/SP"
    const cityState = endereco.match(/([^·\-,\n/]{2,30})\/[A-Za-z]{2}\b/);
    if (cityState?.[1]) {
      return sanitizePixText(cityState[1], 15, 'BRASIL');
    }
  }
  return 'BRASIL';
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

export function buildPixBrCodeResult(input: {
  chavePix: string;
  valorCents: number;
  ref?: string;
  merchantName?: string;
  merchantCity?: string;
  merchantAddressFallback?: string;
}): PixBrCodeResult {
  const validation = validateAndNormalizePixKey(input.chavePix);
  if (!validation.valid) {
    return { ok: false, error: validation.reason };
  }

  const merchantName = sanitizePixText(input.merchantName, 25, 'RECEBEDOR');
  const merchantCity = input.merchantCity?.trim()
    ? sanitizePixText(input.merchantCity, 15, 'BRASIL')
    : resolveMerchantCity(undefined, input.merchantAddressFallback);

  const txid = (input.ref ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  const safeCents = Math.max(0, Math.round(Number(input.valorCents) || 0));

  const merchantAccount =
    tlv('00', 'br.gov.bcb.pix') +
    tlv('01', validation.normalized);

  const parts = [
    tlv('00', '01'),
    tlv('26', merchantAccount),
    tlv('52', '0000'),
    tlv('53', '986'),
  ];

  if (safeCents > 0) {
    const amountStr = (safeCents / 100).toFixed(2);
    parts.push(tlv('54', amountStr));
  }

  parts.push(tlv('58', 'BR'));
  parts.push(tlv('59', merchantName));
  parts.push(tlv('60', merchantCity));
  parts.push(tlv('62', tlv('05', txid)));

  const body = `${parts.join('')}6304`;
  const crc = crc16Ccitt(body);

  return {
    ok: true,
    payload: `${body}${crc}`,
    keyType: validation.type,
    keyLabel: validation.label,
    normalizedKey: validation.normalized,
    merchantName,
    merchantCity,
  };
}

export function formatPixKeyForDisplay(tipo: PixKeyType, chave: string): string {
  if (!chave) return '';
  if (tipo === 'phone') {
    const compact = chave.replace(/[^\d+]/g, '');
    const m = compact.match(/^(\+55)(\d{2})(\d{4,5})(\d{4})$/);
    if (m) {
      return `${m[1]} (${m[2]}) ${m[3]}-${m[4]}`;
    }
    return compact;
  }
  if (tipo === 'cpf') {
    const d = chave.replace(/\D/g, '');
    if (d.length === 11) {
      return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
    }
    return d;
  }
  if (tipo === 'cnpj') {
    const d = chave.replace(/\D/g, '');
    if (d.length === 14) {
      return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
    }
    return d;
  }
  return chave;
}

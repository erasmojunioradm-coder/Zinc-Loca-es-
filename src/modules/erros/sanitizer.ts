/**
 * Mascaramento e explicação amigável de erros (Prompt 3).
 * Remove senhas, tokens e chaves sempre. CPF/CNPJ e telefones podem ser mascarados conforme configuração.
 */

const SECRET_KEY_RE = /(senha|password|token|secret|apikey|api_key|authorization|bearer|pin|chave)/i;
const CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const CNPJ_RE = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
const PHONE_RE = /(?:\+55\s?)?\(?\d{2}\)?\s?9?\d{4}-?\d{4}/g;

export function maskTextSensitive(text: string, maskPersonalData: boolean): string {
  let out = text.replace(
    /(bearer\s+)[a-zA-Z0-9._-]+/gi,
    '$1[OCULTO]'
  );
  if (maskPersonalData) {
    out = out
      .replace(CNPJ_RE, '**.***.***/****-**')
      .replace(CPF_RE, '***.***.***-**')
      .replace(PHONE_RE, '(**) *****-****');
  }
  return out;
}

export function sanitizeValue(
  value: unknown,
  maskPersonalData: boolean,
  depth = 0
): unknown {
  if (depth > 4) return '[profundidade máxima]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return maskTextSensitive(value.slice(0, 800), maskPersonalData);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, maskPersonalData, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_RE.test(key)) {
        out[key] = '[REMOVIDO_POR_SEGURANCA]';
      } else {
        out[key] = sanitizeValue(val, maskPersonalData, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

/**
 * Traduz nomes técnicos de erro para uma frase curta em português simples.
 */
export function buildFriendlyHint(name: string, message: string): string {
  const lower = `${name} ${message}`.toLowerCase();
  if (lower.includes('typeerror')) {
    return 'O sistema tentou usar uma informação que ainda não estava pronta ou estava vazia.';
  }
  if (lower.includes('referenceerror')) {
    return 'Uma parte da tela tentou chamar um item que não foi encontrado.';
  }
  if (lower.includes('quota') || lower.includes('indexeddb') || lower.includes('database') || lower.includes('banco') || lower.includes('sqlite')) {
    return 'Houve uma falha ao ler ou salvar dados no banco local deste computador.';
  }
  if (lower.includes('ipc') || lower.includes('electron') || lower.includes('processo principal')) {
    return 'A comunicação entre a tela e o programa principal falhou.';
  }
  if (lower.includes('network') || lower.includes('fetch')) {
    return 'Não foi possível completar uma conexão externa (verifique sua internet).';
  }
  if (lower.includes('validation') || lower.includes('zod')) {
    return 'Algum campo preenchido não passou na validação de segurança.';
  }
  return 'Ocorreu uma falha inesperada nesta tela. Copie o relatório e cole no Google AI Studio.';
}

export function buildErrorFingerprint(name: string, message: string, moduleName: string): string {
  return `${moduleName}::${name}::${message.slice(0, 120)}`.toLowerCase();
}

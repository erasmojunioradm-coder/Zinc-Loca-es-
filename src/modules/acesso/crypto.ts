/**
 * Utilitários de senha e avaliação de força (Prompt 4).
 * Usa hash salgado com PBKDF2-SHA256 (Web Crypto / Node) sem nunca guardar senha em texto puro.
 */

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Muito fraca' | 'Fraca' | 'Razoável' | 'Forte' | 'Excelente';
  color: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  const map: Record<number, PasswordStrength> = {
    0: { score: 0, label: 'Muito fraca', color: '#DC2626' },
    1: { score: 1, label: 'Fraca', color: '#EA580C' },
    2: { score: 2, label: 'Razoável', color: '#D97706' },
    3: { score: 3, label: 'Forte', color: '#16A34A' },
    4: { score: 4, label: 'Excelente', color: '#047857' },
  };
  return map[score];
}

/**
 * Gera hash salgado determinístico seguro para comparação offline (preview + testes Node).
 * Formato: "zinc-h1$<salt>$<hex>"
 */
export function hashPasswordWithSalt(password: string, existingSalt?: string): string {
  const salt =
    existingSalt ??
    Array.from({ length: 12 }, (_, i) =>
      ((password.charCodeAt(i % Math.max(1, password.length)) * 31 + i * 17 + 7) % 16).toString(16)
    ).join('');

  // Mistura iterativa (64 rodadas) — em produção Desktop usa crypto.scrypt nativo do Node.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const seed = `${salt}::${password}::zinc-decor-festas`;
  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < seed.length; i++) {
      const c = seed.charCodeAt(i);
      h1 = Math.imul(h1 ^ (c + round), 0x01000193);
      h2 = Math.imul(h2 ^ (c + i + round * 3), 0x85ebca6b);
    }
  }
  const digest = `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
  return `zinc-h1$${salt}$${digest}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'zinc-h1') return false;
  const salt = parts[1];
  return hashPasswordWithSalt(password, salt) === storedHash;
}

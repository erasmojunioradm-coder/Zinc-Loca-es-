/**
 * Utilitários criptográficos de senha e PIN (Prompt 4 + Tarefa 22).
 *
 * - Hash principal: PBKDF2-HMAC-SHA256 (RFC 2898) com sal criptográfico aleatório de 16 bytes
 *   e comparação em tempo constante.
 * - Formato de senha/chave: "zinc-pbkdf2$sha256$<iterations>$<saltHex>$<digestHex>"
 * - Formato de PIN PDV:     "zinc-pin-pbkdf2$sha256$<iterations>$<saltHex>$<digestHex>"
 * - Compatibilidade legada: aceita "zinc-h1$<salt>$<hex>" e PIN legível de 4 dígitos
 *   APENAS na verificação para migração imediata ao formato PBKDF2.
 */

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Muito fraca' | 'Fraca' | 'Razoável' | 'Forte' | 'Excelente';
  color: string;
}

export const PBKDF2_PREFIX = 'zinc-pbkdf2';
export const PIN_PBKDF2_PREFIX = 'zinc-pin-pbkdf2';
export const LEGACY_H1_PREFIX = 'zinc-h1';
export const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const DERIVED_KEY_BYTES = 32;

const textEncoder = new TextEncoder();

// Constantes SHA-256 (FIPS 180-4)
const SHA256_IV = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

/**
 * Comprime um bloco de 16 palavras (64 bytes) sobre o estado SHA-256 `state` e escreve o resultado em `out`.
 */
function sha256CompressWords(
  state: Uint32Array,
  blockWords: Uint32Array,
  wScratch: Uint32Array,
  out: Uint32Array
): void {
  for (let i = 0; i < 16; i++) {
    wScratch[i] = blockWords[i];
  }
  for (let i = 16; i < 64; i++) {
    const w15 = wScratch[i - 15];
    const w2 = wScratch[i - 2];
    const s0 = (rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3)) >>> 0;
    const s1 = (rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10)) >>> 0;
    wScratch[i] = (wScratch[i - 16] + s0 + wScratch[i - 7] + s1) >>> 0;
  }

  let a = state[0];
  let b = state[1];
  let c = state[2];
  let d = state[3];
  let e = state[4];
  let f = state[5];
  let g = state[6];
  let h = state[7];

  for (let i = 0; i < 64; i++) {
    const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
    const ch = ((e & f) ^ (~e & g)) >>> 0;
    const temp1 = (h + S1 + ch + SHA256_K[i] + wScratch[i]) >>> 0;
    const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
    const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
    const temp2 = (S0 + maj) >>> 0;

    h = g;
    g = f;
    f = e;
    e = (d + temp1) >>> 0;
    d = c;
    c = b;
    b = a;
    a = (temp1 + temp2) >>> 0;
  }

  out[0] = (state[0] + a) >>> 0;
  out[1] = (state[1] + b) >>> 0;
  out[2] = (state[2] + c) >>> 0;
  out[3] = (state[3] + d) >>> 0;
  out[4] = (state[4] + e) >>> 0;
  out[5] = (state[5] + f) >>> 0;
  out[6] = (state[6] + g) >>> 0;
  out[7] = (state[7] + h) >>> 0;
}

function bytesToWordsBE(bytes: Uint8Array, offset: number, outWords: Uint32Array): void {
  for (let i = 0; i < 16; i++) {
    const j = offset + i * 4;
    outWords[i] =
      ((bytes[j] << 24) |
        (bytes[j + 1] << 16) |
        (bytes[j + 2] << 8) |
        bytes[j + 3]) >>>
      0;
  }
}

function sha256Continue(
  initialState: Uint32Array,
  prefixBytesProcessed: number,
  data: Uint8Array
): Uint32Array {
  const totalBytes = prefixBytesProcessed + data.length;
  const padZeroLen = (64 - ((data.length + 9) % 64)) % 64;
  const paddedLen = data.length + 1 + padZeroLen + 8;
  const padded = new Uint8Array(paddedLen);
  padded.set(data, 0);
  padded[data.length] = 0x80;

  const totalBits = totalBytes * 8;
  const highBits = Math.floor(totalBits / 0x100000000);
  const lowBits = totalBits >>> 0;
  padded[paddedLen - 8] = (highBits >>> 24) & 0xff;
  padded[paddedLen - 7] = (highBits >>> 16) & 0xff;
  padded[paddedLen - 6] = (highBits >>> 8) & 0xff;
  padded[paddedLen - 5] = highBits & 0xff;
  padded[paddedLen - 4] = (lowBits >>> 24) & 0xff;
  padded[paddedLen - 3] = (lowBits >>> 16) & 0xff;
  padded[paddedLen - 2] = (lowBits >>> 8) & 0xff;
  padded[paddedLen - 1] = lowBits & 0xff;

  const state = new Uint32Array(initialState);
  const blockWords = new Uint32Array(16);
  const wScratch = new Uint32Array(64);
  for (let offset = 0; offset < padded.length; offset += 64) {
    bytesToWordsBE(padded, offset, blockWords);
    sha256CompressWords(state, blockWords, wScratch, state);
  }
  return state;
}

function wordsToBytesBE(words: Uint32Array): Uint8Array {
  const out = new Uint8Array(words.length * 4);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    out[i * 4] = (w >>> 24) & 0xff;
    out[i * 4 + 1] = (w >>> 16) & 0xff;
    out[i * 4 + 2] = (w >>> 8) & 0xff;
    out[i * 4 + 3] = w & 0xff;
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function getRandomSaltBytes(length = SALT_BYTES): Uint8Array {
  const csprng = globalThis.crypto;
  if (!csprng || typeof csprng.getRandomValues !== 'function') {
    throw new Error('Gerador criptográfico aleatório indisponível neste ambiente.');
  }
  const salt = new Uint8Array(length);
  csprng.getRandomValues(salt);
  return salt;
}

/**
 * PBKDF2-HMAC-SHA256 (RFC 2898) compatível byte a byte com Web Crypto e Node crypto.pbkdf2Sync.
 */
export function derivePbkdf2Sha256(
  passwordBytes: Uint8Array,
  saltBytes: Uint8Array,
  iterations = PBKDF2_ITERATIONS,
  dkLen = DERIVED_KEY_BYTES
): Uint8Array {
  if (!Number.isInteger(iterations) || iterations < 1) {
    throw new Error('Número de iterações PBKDF2 inválido.');
  }

  // Normaliza chave HMAC para bloco de 64 bytes
  const keyBlock = new Uint8Array(64);
  if (passwordBytes.length > 64) {
    const hashedKey = wordsToBytesBE(sha256Continue(SHA256_IV, 0, passwordBytes));
    keyBlock.set(hashedKey, 0);
  } else {
    keyBlock.set(passwordBytes, 0);
  }

  const ipadBytes = new Uint8Array(64);
  const opadBytes = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    ipadBytes[i] = keyBlock[i] ^ 0x36;
    opadBytes[i] = keyBlock[i] ^ 0x5c;
  }

  // Pré-computa estados SHA-256 de (K' ^ ipad) e (K' ^ opad) fora do laço
  const wScratch = new Uint32Array(64);
  const padWords = new Uint32Array(16);

  const ipadState = new Uint32Array(8);
  bytesToWordsBE(ipadBytes, 0, padWords);
  sha256CompressWords(SHA256_IV, padWords, wScratch, ipadState);

  const opadState = new Uint32Array(8);
  bytesToWordsBE(opadBytes, 0, padWords);
  sha256CompressWords(SHA256_IV, padWords, wScratch, opadState);

  const blockCount = Math.ceil(dkLen / 32);
  const derived = new Uint8Array(blockCount * 32);

  // Bloco fixo de 64 bytes para hash de 32 bytes (96 bytes totais = 768 bits)
  const block32Padded = new Uint32Array(16);
  block32Padded[8] = 0x80000000;
  block32Padded[15] = 768; // (64 + 32) * 8 bits

  const uWords = new Uint32Array(8);
  const tWords = new Uint32Array(8);
  const innerWords = new Uint32Array(8);

  const saltWithCounter = new Uint8Array(saltBytes.length + 4);
  saltWithCounter.set(saltBytes, 0);

  for (let blockIdx = 1; blockIdx <= blockCount; blockIdx++) {
    saltWithCounter[saltBytes.length] = (blockIdx >>> 24) & 0xff;
    saltWithCounter[saltBytes.length + 1] = (blockIdx >>> 16) & 0xff;
    saltWithCounter[saltBytes.length + 2] = (blockIdx >>> 8) & 0xff;
    saltWithCounter[saltBytes.length + 3] = blockIdx & 0xff;

    // U_1 = HMAC(P, S || INT(blockIdx))
    const u1Inner = sha256Continue(ipadState, 64, saltWithCounter);
    for (let k = 0; k < 8; k++) block32Padded[k] = u1Inner[k];
    sha256CompressWords(opadState, block32Padded, wScratch, uWords);

    for (let k = 0; k < 8; k++) {
      tWords[k] = uWords[k];
    }

    // U_2 .. U_c sem alocação no laço interno
    for (let iter = 2; iter <= iterations; iter++) {
      for (let k = 0; k < 8; k++) block32Padded[k] = uWords[k];
      sha256CompressWords(ipadState, block32Padded, wScratch, innerWords);

      for (let k = 0; k < 8; k++) block32Padded[k] = innerWords[k];
      sha256CompressWords(opadState, block32Padded, wScratch, uWords);

      for (let k = 0; k < 8; k++) {
        tWords[k] = (tWords[k] ^ uWords[k]) >>> 0;
      }
    }

    derived.set(wordsToBytesBE(tWords), (blockIdx - 1) * 32);
  }

  return derived.slice(0, dkLen);
}

/**
 * Verificação legada "zinc-h1" mantida EXCLUSIVAMENTE para validar e migrar senhas antigas.
 * Nunca deve ser usada para gerar novos hashes.
 */
function computeLegacyH1(password: string, salt: string): string {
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
  return `${LEGACY_H1_PREFIX}$${salt}$${digest}`;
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

function hashSecretWithPbkdf2(secret: string, prefix: string, existingSaltHex?: string): string {
  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex) ?? textEncoder.encode(existingSaltHex)
    : getRandomSaltBytes(SALT_BYTES);
  const saltHex = bytesToHex(saltBytes);
  const secretBytes = textEncoder.encode(secret);
  const digestBytes = derivePbkdf2Sha256(secretBytes, saltBytes, PBKDF2_ITERATIONS, DERIVED_KEY_BYTES);
  return `${prefix}$sha256$${PBKDF2_ITERATIONS}$${saltHex}$${bytesToHex(digestBytes)}`;
}

function verifyPbkdf2Hash(secret: string, storedHash: string, expectedPrefix: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 5) return false;
  const [prefix, alg, iterStr, saltHex, expectedDigestHex] = parts;
  if (prefix !== expectedPrefix || alg !== 'sha256') return false;

  const iterations = Number(iterStr);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 2_000_000) {
    return false;
  }

  const saltBytes = hexToBytes(saltHex);
  const expectedBytes = hexToBytes(expectedDigestHex);
  if (!saltBytes || !expectedBytes || expectedBytes.length !== DERIVED_KEY_BYTES) {
    return false;
  }

  const derivedBytes = derivePbkdf2Sha256(
    textEncoder.encode(secret),
    saltBytes,
    iterations,
    expectedBytes.length
  );
  return constantTimeEqualBytes(derivedBytes, expectedBytes);
}

export function isLegacyPasswordHash(storedHash: string): boolean {
  return typeof storedHash === 'string' && storedHash.startsWith(`${LEGACY_H1_PREFIX}$`);
}

export function isCurrentPasswordHash(storedHash: string): boolean {
  return typeof storedHash === 'string' && storedHash.startsWith(`${PBKDF2_PREFIX}$`);
}

/**
 * Gera hash seguro PBKDF2-HMAC-SHA256 com sal criptográfico aleatório.
 * Formato: "zinc-pbkdf2$sha256$100000$<saltHex>$<digestHex>"
 */
export function hashPasswordWithSalt(password: string, existingSaltHex?: string): string {
  return hashSecretWithPbkdf2(password, PBKDF2_PREFIX, existingSaltHex);
}

export interface SecretVerificationResult {
  valid: boolean;
  upgradedHash?: string;
}

/**
 * Verifica uma senha/chave de recuperação contra o hash armazenado.
 * Se o hash ainda estiver no formato legado `zinc-h1$`, retorna `upgradedHash` com o novo
 * formato PBKDF2-HMAC-SHA256 para conversão imediata no banco local.
 */
export function verifyPasswordWithUpgrade(
  password: string,
  storedHash: string
): SecretVerificationResult {
  if (!storedHash || typeof storedHash !== 'string') {
    return { valid: false };
  }

  if (storedHash.startsWith(`${PBKDF2_PREFIX}$`)) {
    const valid = verifyPbkdf2Hash(password, storedHash, PBKDF2_PREFIX);
    if (!valid) return { valid: false };

    const parts = storedHash.split('$');
    const iterations = Number(parts[2]);
    if (iterations < PBKDF2_ITERATIONS) {
      return { valid: true, upgradedHash: hashPasswordWithSalt(password) };
    }
    return { valid: true };
  }

  if (storedHash.startsWith(`${LEGACY_H1_PREFIX}$`)) {
    const parts = storedHash.split('$');
    if (parts.length !== 3 || !parts[1] || !parts[2]) {
      return { valid: false };
    }
    const candidate = computeLegacyH1(password, parts[1]);
    const valid = constantTimeEqualBytes(
      textEncoder.encode(candidate),
      textEncoder.encode(storedHash)
    );
    if (!valid) return { valid: false };
    return {
      valid: true,
      upgradedHash: hashPasswordWithSalt(password),
    };
  }

  return { valid: false };
}

export function verifyPassword(password: string, storedHash: string): boolean {
  return verifyPasswordWithUpgrade(password, storedHash).valid;
}

export function isPlaintextPin(value: string): boolean {
  return typeof value === 'string' && /^\d{4}$/.test(value);
}

export function isProtectedPinHash(value: string): boolean {
  return typeof value === 'string' && value.startsWith(`${PIN_PBKDF2_PREFIX}$`);
}

/**
 * Gera hash protegido para o PIN de 4 dígitos do PDV usando PBKDF2-HMAC-SHA256 e sal aleatório.
 */
export function hashPin(pin: string): string {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error('O PIN do PDV deve ter exatamente 4 dígitos numéricos.');
  }
  return hashSecretWithPbkdf2(pin, PIN_PBKDF2_PREFIX);
}

/**
 * Verifica um PIN de 4 dígitos contra o hash armazenado (ou PIN legado em texto puro para conversão).
 */
export function verifyPinWithUpgrade(pin: string, storedPinOrHash: string): SecretVerificationResult {
  if (!/^\d{4}$/.test(pin) || !storedPinOrHash || typeof storedPinOrHash !== 'string') {
    return { valid: false };
  }

  if (isProtectedPinHash(storedPinOrHash)) {
    const valid = verifyPbkdf2Hash(pin, storedPinOrHash, PIN_PBKDF2_PREFIX);
    if (!valid) return { valid: false };
    const iterations = Number(storedPinOrHash.split('$')[2]);
    if (iterations < PBKDF2_ITERATIONS) {
      return { valid: true, upgradedHash: hashPin(pin) };
    }
    return { valid: true };
  }

  if (isPlaintextPin(storedPinOrHash)) {
    const valid = constantTimeEqualBytes(
      textEncoder.encode(pin),
      textEncoder.encode(storedPinOrHash)
    );
    if (!valid) return { valid: false };
    return {
      valid: true,
      upgradedHash: hashPin(pin),
    };
  }

  return { valid: false };
}

export function verifyPin(pin: string, storedPinOrHash: string): boolean {
  return verifyPinWithUpgrade(pin, storedPinOrHash).valid;
}

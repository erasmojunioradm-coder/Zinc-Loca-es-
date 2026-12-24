import fs from 'node:fs';
import path from 'node:path';

export type VaultSecretKey = 'github_update_token';

export interface SafeStorageBackend {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

interface StoredVaultEntry {
  ciphertextBase64: string;
  maskedHint: string;
  updatedAtIso: string;
}

interface VaultFilePayload {
  version: 1;
  entries: Partial<Record<VaultSecretKey, StoredVaultEntry>>;
}

export interface SecretStatusResult {
  available: boolean;
  hasSecret: boolean;
  maskedHint: string;
}

export interface SecretSaveResult {
  ok: boolean;
  available: boolean;
  hasSecret: boolean;
  maskedHint: string;
  error?: string;
}

export function maskSecretHint(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > 8) {
    return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
  }
  return '•••••••• (cofre)';
}

/**
 * Cofre seguro de credenciais do ZiNC Desktop backed by Electron `safeStorage`.
 * Fail-closed: nunca grava segredo em texto puro caso o cofre do SO esteja indisponível.
 */
export class SecretsVaultManager {
  constructor(
    private readonly vaultFilePath: string,
    private readonly backend: SafeStorageBackend
  ) {}

  private readFilePayload(): VaultFilePayload {
    try {
      if (!fs.existsSync(this.vaultFilePath)) {
        return { version: 1, entries: {} };
      }
      const raw = fs.readFileSync(this.vaultFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VaultFilePayload>;
      if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === 'object') {
        return { version: 1, entries: parsed.entries };
      }
    } catch {
      // Arquivo corrompido ou ilegível -> trata como vazio sem vazar
    }
    return { version: 1, entries: {} };
  }

  private writeFilePayload(payload: VaultFilePayload): void {
    const dir = path.dirname(this.vaultFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tempPath = `${this.vaultFilePath}.${Date.now()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(payload, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tempPath, this.vaultFilePath);
  }

  getStatus(key: VaultSecretKey): SecretStatusResult {
    const available = this.backend.isEncryptionAvailable();
    const payload = this.readFilePayload();
    const entry = payload.entries[key];
    return {
      available,
      hasSecret: Boolean(entry?.ciphertextBase64),
      maskedHint: entry?.maskedHint ?? '',
    };
  }

  getSecretStatus(key: VaultSecretKey): SecretStatusResult {
    return this.getStatus(key);
  }

  setSecret(key: VaultSecretKey, rawValue: string): SecretSaveResult {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      this.deleteSecret(key);
      return {
        ok: true,
        available: this.backend.isEncryptionAvailable(),
        hasSecret: false,
        maskedHint: '',
      };
    }

    if (!this.backend.isEncryptionAvailable()) {
      return {
        ok: false,
        available: false,
        hasSecret: false,
        maskedHint: '',
        error:
          'Cofre seguro do sistema operacional indisponível (safeStorage). Por segurança, o token não foi gravado em texto puro.',
      };
    }

    const encrypted = this.backend.encryptString(trimmed);
    const maskedHint = maskSecretHint(trimmed);
    const payload = this.readFilePayload();
    payload.entries[key] = {
      ciphertextBase64: encrypted.toString('base64'),
      maskedHint,
      updatedAtIso: new Date().toISOString(),
    };
    this.writeFilePayload(payload);

    return {
      ok: true,
      available: true,
      hasSecret: true,
      maskedHint,
    };
  }

  deleteSecret(key: VaultSecretKey): SecretStatusResult {
    const payload = this.readFilePayload();
    if (payload.entries[key]) {
      delete payload.entries[key];
      this.writeFilePayload(payload);
    }
    return this.getStatus(key);
  }

  /**
   * Uso exclusivo do processo principal (Electron main). Nunca expor este retorno via IPC.
   */
  getSecretForMainProcess(key: VaultSecretKey): string | null {
    if (!this.backend.isEncryptionAvailable()) {
      return null;
    }
    const payload = this.readFilePayload();
    const entry = payload.entries[key];
    if (!entry?.ciphertextBase64) return null;
    try {
      const buf = Buffer.from(entry.ciphertextBase64, 'base64');
      const decrypted = this.backend.decryptString(buf);
      return decrypted.trim() || null;
    } catch {
      return null;
    }
  }
}

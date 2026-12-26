import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_SNAPSHOT_FILENAME,
  DEXIE_DB_NAME,
  MIGRATIONS_AUDIT_TABLE,
  PASSWORD_PBKDF2_PREFIX,
  PIN_PBKDF2_PREFIX,
  RECOVERY_KEY_PREFIX,
  SIGNED_ATTACHMENTS_IDB_NAME,
  SQLITE_DB_FILENAME,
  STORAGE_KEYS,
  STORAGE_PREFIX,
} from '../src/config/storageKeys';
import {
  hashPasswordWithSalt,
  hashPin,
  PBKDF2_PREFIX,
  PIN_PBKDF2_PREFIX as CRYPTO_PIN_PREFIX,
} from '../src/modules/acesso/crypto';
import { generateRecoveryKey } from '../src/modules/acesso/inactivity';

function collectCodeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectCodeFiles(full));
    } else if (/\.(ts|tsx|mjs|js)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('Identidade de armazenamento, bancos locais e criptografia (Tarefa 5)', () => {
  it('mantém todas as chaves centrais com prefixo locadecora_ sem duplicatas e compatíveis com o IPC', () => {
    const values = Object.values(STORAGE_KEYS);
    expect(values.length).toBeGreaterThanOrEqual(30);
    expect(new Set(values).size).toBe(values.length);
    for (const key of values) {
      expect(key.startsWith(STORAGE_PREFIX)).toBe(true);
      expect(key).toMatch(/^locadecora_[a-z0-9_]{2,64}$/);
    }

    expect(SQLITE_DB_FILENAME).toBe('locadecora.sqlite');
    expect(DEXIE_DB_NAME).toBe('locadecora_db');
    expect(SIGNED_ATTACHMENTS_IDB_NAME).toBe('locadecora_signed_attachments_v1');
    expect(MIGRATIONS_AUDIT_TABLE).toBe('locadecora_migrations_audit');
    expect(BACKUP_FORMAT).toBe('locadecora-backup-v1');
    expect(BACKUP_SNAPSHOT_FILENAME).toBe('locadecora-database-snapshot.json');
  });

  it('usa prefixos PBKDF2 locadecora- e chave de recuperação LD-', () => {
    expect(PBKDF2_PREFIX).toBe(PASSWORD_PBKDF2_PREFIX);
    expect(CRYPTO_PIN_PREFIX).toBe(PIN_PBKDF2_PREFIX);
    expect(RECOVERY_KEY_PREFIX).toBe('LD');

    expect(hashPasswordWithSalt('TesteForte@1')).toMatch(/^locadecora-pbkdf2\$sha256\$/);
    expect(hashPin('4826')).toMatch(/^locadecora-pin-pbkdf2\$sha256\$/);
    expect(generateRecoveryKey()).toMatch(/^LD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  });

  it('garante ausência de chaves, bancos, formatos de backup e hashes legados da ZiNC em src/ e electron/', () => {
    const root = path.resolve(import.meta.dirname, '..');
    const files = [
      ...collectCodeFiles(path.join(root, 'src')),
      ...collectCodeFiles(path.join(root, 'electron')),
    ];
    const forbidden =
      /\bzinc_(?!session\b)[a-z0-9_]+|zinc\.sqlite|zinc-backup-v1|zinc-database-snapshot\.json|zinc-pbkdf2|zinc-pin-pbkdf2|zinc-h1|\bZINC_TABLES\b|\bZINC_SCHEMA_VERSION\b|\bZincTableName\b|\bzincVersion\b|__zincContractAttachments|\bversaoZiNC\b|\bisLegacyPasswordHash\b/;

    const offenders: string[] = [];
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      const match = text.match(forbidden);
      if (match) {
        offenders.push(`${path.relative(root, file)} => ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

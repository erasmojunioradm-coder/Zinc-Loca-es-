import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCESS_STORAGE_KEY, useAccessStore } from '../src/modules/acesso/accessStore';
import {
  encodeBackupEnvelope,
  extractSnapshotJsonFromStoredZip,
} from '../src/modules/backup/backupCryptoAndZip';
import {
  applySnapshotToStorage,
  useBackupStore,
} from '../src/modules/backup/backupStore';
import { setRestoreWriteLock } from '../src/modules/backup/restoreLock';
import { APP_SCHEMA_VERSION, PRODUCT_VERSION } from '../src/version';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

function readPersistedCompanyName(): string | undefined {
  const raw = globalThis.localStorage.getItem(ACCESS_STORAGE_KEY);
  if (!raw) return undefined;
  const parsed = JSON.parse(raw) as { company?: { nomeFantasia?: string } };
  return parsed.company?.nomeFantasia;
}

describe('Segurança de restauração e importação de backup (Tarefa 3)', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    setRestoreWriteLock(false);
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    useBackupStore.setState({ backups: [] });
    useAccessStore.getState().setCompany({ nomeFantasia: 'ZiNC Inicial' });
  });

  afterEach(() => {
    setRestoreWriteLock(false);
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  it('restaura backup local sem sobrescrever locadecora_acesso_v1 com dados antigos da memória', async () => {
    useAccessStore.getState().setCompany({ nomeFantasia: 'ZiNC Original' });
    expect(readPersistedCompanyName()).toBe('ZiNC Original');

    const backupRes = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Admin',
    });
    expect(backupRes.ok).toBe(true);
    expect(backupRes.record).toBeDefined();

    useAccessStore.getState().setCompany({ nomeFantasia: 'ZiNC Alterada' });
    expect(readPersistedCompanyName()).toBe('ZiNC Alterada');

    const restored = await useBackupStore.getState().restoreBackup({
      backupId: backupRes.record!.id,
      actorName: 'Admin',
    });
    expect(restored.ok).toBe(true);
    expect(readPersistedCompanyName()).toBe('ZiNC Original');

    // Mesmo que algum módulo tente registrar auditoria antes do reload, não pode regravar por cima
    useAccessStore.getState().logAudit('Backup', 'Teste pós-restauração', 'Não deve sobrescrever');
    expect(readPersistedCompanyName()).toBe('ZiNC Original');
  });

  it('permite exportar ZIP (sem senha) e importar de volta restaurando no localStorage', async () => {
    useAccessStore.getState().setCompany({ nomeFantasia: 'Empresa Exportada' });
    const exported = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Admin',
    });
    expect(exported.ok && exported.zipBytes).toBeTruthy();

    useAccessStore.getState().setCompany({ nomeFantasia: 'Empresa Nova Sobrescrita' });
    expect(readPersistedCompanyName()).toBe('Empresa Nova Sobrescrita');

    const extracted = extractSnapshotJsonFromStoredZip(exported.zipBytes!);
    expect(extracted).toBeTruthy();

    const imported = await useBackupStore.getState().importExternalBackupJson({
      envelopeJson: extracted!,
      actorName: 'Admin',
    });
    expect(imported.ok).toBe(true);
    expect(readPersistedCompanyName()).toBe('Empresa Exportada');
  });

  it('permite exportar ZIP com senha AES-256, bloqueia senha errada e importa com senha certa', async () => {
    useAccessStore.getState().setCompany({ nomeFantasia: 'Empresa Protegida' });
    const exported = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      password: 'SenhaForte#123',
      actorName: 'Admin',
    });
    expect(exported.ok && exported.zipBytes).toBeTruthy();

    useAccessStore.getState().setCompany({ nomeFantasia: 'Empresa Atual' });
    const extracted = extractSnapshotJsonFromStoredZip(exported.zipBytes!);
    expect(extracted).toBeTruthy();

    const wrong = await useBackupStore.getState().importExternalBackupJson({
      envelopeJson: extracted!,
      password: 'Errada',
      actorName: 'Admin',
    });
    expect(wrong.ok).toBe(false);
    expect(readPersistedCompanyName()).toBe('Empresa Atual');

    const right = await useBackupStore.getState().importExternalBackupJson({
      envelopeJson: extracted!,
      password: 'SenhaForte#123',
      actorName: 'Admin',
    });
    expect(right.ok).toBe(true);
    expect(readPersistedCompanyName()).toBe('Empresa Protegida');
  });

  it('rejeita backup sem chaves zinc_* e preserva dados atuais sem criar backup de segurança', async () => {
    useAccessStore.getState().setCompany({ nomeFantasia: 'Empresa Preservada' });
    const emptyEnvelope = await encodeBackupEnvelope({
      appVersion: PRODUCT_VERSION,
      schemaVersion: APP_SCHEMA_VERSION,
      createdAtIso: '2026-12-21T12:00:00.000Z',
      data: { outra_chave: true },
    });

    const beforeCount = useBackupStore.getState().backups.length;
    const res = await useBackupStore.getState().importExternalBackupJson({
      envelopeJson: emptyEnvelope.envelopeJson,
      actorName: 'Admin',
    });

    expect(res.ok).toBe(false);
    expect(readPersistedCompanyName()).toBe('Empresa Preservada');
    expect(useBackupStore.getState().backups.length).toBe(beforeCount);
  });

  it('desfaz gravações parciais se localStorage.setItem falhar no meio da restauração', () => {
    globalThis.localStorage.setItem('locadecora_teste_a', JSON.stringify({ v: 'antigo-a' }));
    globalThis.localStorage.setItem('locadecora_teste_b', JSON.stringify({ v: 'antigo-b' }));

    const storage = globalThis.localStorage;
    const originalSetItem = storage.setItem.bind(storage);
    let callCount = 0;

    vi.spyOn(storage, 'setItem').mockImplementation((key: string, value: string) => {
      callCount += 1;
      if (callCount === 2) {
        throw new Error('QuotaExceededError');
      }
      originalSetItem(key, value);
    });

    expect(() =>
      applySnapshotToStorage({
        locadecora_teste_a: { v: 'novo-a' },
        locadecora_teste_b: { v: 'novo-b' },
      })
    ).toThrow();

    expect(JSON.parse(globalThis.localStorage.getItem('locadecora_teste_a')!)).toEqual({
      v: 'antigo-a',
    });
    expect(JSON.parse(globalThis.localStorage.getItem('locadecora_teste_b')!)).toEqual({
      v: 'antigo-b',
    });
  });

  it('restaura múltiplos módulos (acentos, emojis, dados reais) e garante backup de segurança gravado no localStorage', async () => {
    useAccessStore.getState().setCompany({ nomeFantasia: 'ZiNC Festas & Decoração — SP 🎉' });
    globalThis.localStorage.setItem(
      'locadecora_clientes_v1',
      JSON.stringify([{ id: 'cli-real-1', nome: 'Ana Júlia Conceição' }])
    );
    globalThis.localStorage.setItem(
      'locadecora_orcamentos_v1',
      JSON.stringify([{ id: 'orc-real-1', totalCents: 245000 }])
    );
    globalThis.localStorage.setItem(
      'locadecora_pdv_v1',
      JSON.stringify({ sales: [{ id: 'pdv-1', totalCents: 18900 }] })
    );
    globalThis.localStorage.setItem(
      'locadecora_financeiro_v1',
      JSON.stringify({ payables: [{ id: 'pag-1', valorCents: 9900 }] })
    );

    const bkp = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Admin',
    });
    expect(bkp.ok && bkp.record).toBeTruthy();

    // Altera todos os módulos após o backup
    useAccessStore.getState().setCompany({ nomeFantasia: 'Nome Alterado' });
    globalThis.localStorage.setItem('locadecora_clientes_v1', JSON.stringify([]));
    globalThis.localStorage.setItem('locadecora_orcamentos_v1', JSON.stringify([]));
    globalThis.localStorage.setItem('locadecora_pdv_v1', JSON.stringify({ sales: [] }));
    globalThis.localStorage.setItem('locadecora_financeiro_v1', JSON.stringify({ payables: [] }));

    const restored = await useBackupStore.getState().restoreBackup({
      backupId: bkp.record!.id,
      actorName: 'Admin',
    });
    expect(restored.ok).toBe(true);
    expect(restored.safetyBackupId).toBeTruthy();

    // Confirma que todos os módulos voltaram no localStorage
    expect(readPersistedCompanyName()).toBe('ZiNC Festas & Decoração — SP 🎉');
    expect(JSON.parse(globalThis.localStorage.getItem('locadecora_clientes_v1')!)[0].nome).toBe(
      'Ana Júlia Conceição'
    );
    expect(JSON.parse(globalThis.localStorage.getItem('locadecora_orcamentos_v1')!)[0].totalCents).toBe(
      245000
    );
    expect(JSON.parse(globalThis.localStorage.getItem('locadecora_pdv_v1')!).sales[0].totalCents).toBe(
      18900
    );
    expect(
      JSON.parse(globalThis.localStorage.getItem('locadecora_financeiro_v1')!).payables[0].valorCents
    ).toBe(9900);

    // Confirma que o backup de segurança realmente está gravado em locadecora_backup_v1
    const rawBackups = JSON.parse(globalThis.localStorage.getItem('locadecora_backup_v1')!) as {
      backups: Array<{ id: string; reason: string }>;
    };
    expect(rawBackups.backups.some((b) => b.id === restored.safetyBackupId && b.reason === 'pre_restauracao')).toBe(
      true
    );

    // Bloqueia segunda restauração enquanto a trava estiver ativa
    const second = await useBackupStore.getState().restoreBackup({
      backupId: bkp.record!.id,
      actorName: 'Admin',
    });
    expect(second.ok).toBe(false);
  });

  it('rejeita arquivo ZIP malformado (uncompSize diferente de compSize)', async () => {
    const exported = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Admin',
    });
    expect(exported.ok && exported.zipBytes).toBeTruthy();

    const corruptedZip = new Uint8Array(exported.zipBytes!);
    const view = new DataView(corruptedZip.buffer);
    let offset = 0;
    let patched = false;
    while (offset + 30 <= corruptedZip.length) {
      if (view.getUint32(offset, true) !== 0x04034b50) break;
      const compSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const name = new TextDecoder().decode(
        corruptedZip.subarray(offset + 30, offset + 30 + nameLen)
      );
      if (name === 'locadecora-database-snapshot.json') {
        view.setUint32(offset + 22, compSize + 99, true);
        patched = true;
        break;
      }
      offset += 30 + nameLen + extraLen + compSize;
    }
    expect(patched).toBe(true);
    expect(extractSnapshotJsonFromStoredZip(corruptedZip)).toBeNull();
  });

  it('cancela restauração e preserva dados se o backup de segurança pré-restauração não for gravado no localStorage', async () => {
    useAccessStore.getState().setCompany({ nomeFantasia: 'ZiNC Ponto Bom' });
    const bkp = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Admin',
    });
    expect(bkp.ok && bkp.record).toBeTruthy();

    useAccessStore.getState().setCompany({ nomeFantasia: 'ZiNC Antes de Restaurar' });

    const storage = globalThis.localStorage;
    const originalSetItem = storage.setItem.bind(storage);
    vi.spyOn(storage, 'setItem').mockImplementation((key: string, value: string) => {
      if (key === 'locadecora_backup_v1') {
        throw new Error('QuotaExceededError');
      }
      originalSetItem(key, value);
    });

    const res = await useBackupStore.getState().restoreBackup({
      backupId: bkp.record!.id,
      actorName: 'Admin',
    });
    expect(res.ok).toBe(false);
    expect(readPersistedCompanyName()).toBe('ZiNC Antes de Restaurar');
  });

  it('não salva backup em texto puro quando o usuário informa senha e crypto.subtle está indisponível', async () => {
    const originalCrypto = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', {
      value: undefined,
      configurable: true,
    });
    try {
      await expect(
        encodeBackupEnvelope({
          appVersion: PRODUCT_VERSION,
          schemaVersion: APP_SCHEMA_VERSION,
          createdAtIso: '2026-12-21T12:00:00.000Z',
          data: { locadecora_acesso_v1: { company: { nomeFantasia: 'Segredo' } } },
          password: 'SenhaSuperSecreta#1',
        })
      ).rejects.toThrow(/AES-256/i);
    } finally {
      Object.defineProperty(globalThis, 'crypto', {
        value: originalCrypto,
        configurable: true,
      });
    }
  });
});

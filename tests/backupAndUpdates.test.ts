import { describe, expect, it } from 'vitest';
import {
  buildBackupZipBytes,
  decodeAndVerifyBackupEnvelope,
  encodeBackupEnvelope,
  extractSnapshotJsonFromStoredZip,
} from '../src/modules/backup/backupCryptoAndZip';
import { useBackupStore } from '../src/modules/backup/backupStore';
import {
  compareSemver,
  createSimulatedTestRelease,
  fetchLatestGithubRelease,
  isRemoteVersionNewer,
  normalizeVersion,
} from '../src/modules/backup/githubUpdateService';
import { APP_SCHEMA_VERSION, PRODUCT_VERSION } from '../src/version';

describe('Backup, Criptografia AES-256 e Atualização via GitHub (Prompt 21)', () => {
  it('compara versões SemVer corretamente para decidir atualização', async () => {
    expect(normalizeVersion('v1.30.3 ')).toBe('1.30.3');
    expect(normalizeVersion(' v 1.30.4-rc1 ')).toBe('1.30.4');
    expect(compareSemver('1.19.1', '1.19.0')).toBeGreaterThan(0);
    expect(compareSemver('2.0.0', '1.99.9')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.1', '1.19.0')).toBeLessThan(0);
    expect(compareSemver('v1.30.3', '1.30.3')).toBe(0);
    expect(isRemoteVersionNewer('v1.30.3', '1.30.3')).toBe(false);
    expect(isRemoteVersionNewer('1.30.2', '1.30.3')).toBe(false);
    expect(isRemoteVersionNewer('v1.30.4', '1.30.3')).toBe(true);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v1.30.4',
          published_at: '2026-12-20T10:00:00.000Z',
          body: 'Release atual',
          assets: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    try {
      const sameRes = await fetchLatestGithubRelease({
        owner: 'erasmojunioradm-coder',
        repo: 'Zinc-Loca-es-',
        currentVersion: '1.30.4',
      });
      expect(sameRes.status).toBe('up_to_date');
      expect(sameRes.release).toBeUndefined();
      expect(sameRes.message).toBe('Você já está na versão mais recente (v1.30.4).');

      const newerRes = await fetchLatestGithubRelease({
        owner: 'erasmojunioradm-coder',
        repo: 'Zinc-Loca-es-',
        currentVersion: '1.30.3',
      });
      expect(newerRes.status).toBe('update_available');
      expect(newerRes.release?.version).toBe('1.30.4');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('gera, compacta em ZIP, extrai e valida integridade do backup sem senha', async () => {
    const sampleData = { locadecora_test_clientes: [{ id: 'c1', nome: 'Mariana Festa' }] };
    const encoded = await encodeBackupEnvelope({
      appVersion: PRODUCT_VERSION,
      schemaVersion: APP_SCHEMA_VERSION,
      createdAtIso: '2026-12-20T10:00:00.000Z',
      data: sampleData,
    });

    expect(encoded.encrypted).toBe(false);

    const zipBytes = buildBackupZipBytes({
      fileNameBase: `LocaDecora_backup_2026-12-20_10-00_v${PRODUCT_VERSION}.zip`,
      envelopeJson: encoded.envelopeJson,
      appVersion: PRODUCT_VERSION,
      schemaVersion: APP_SCHEMA_VERSION,
      createdAtIso: '2026-12-20T10:00:00.000Z',
    });

    // Cabeçalho ZIP padrão PK\x03\x04
    expect(zipBytes[0]).toBe(0x50);
    expect(zipBytes[1]).toBe(0x4b);

    const extractedJson = extractSnapshotJsonFromStoredZip(zipBytes);
    expect(extractedJson).toBeTruthy();

    const verified = await decodeAndVerifyBackupEnvelope({
      envelopeJson: extractedJson!,
      currentSchemaVersion: APP_SCHEMA_VERSION,
    });
    expect(verified.ok).toBe(true);
    expect(verified.data).toEqual(sampleData);
  });

  it('protege backup com senha AES-256 e bloqueia senha incorreta ou adulteração', async () => {
    const sampleData = { locadecora_test_financeiro: { saldoCents: 150000 } };
    const encoded = await encodeBackupEnvelope({
      appVersion: PRODUCT_VERSION,
      schemaVersion: APP_SCHEMA_VERSION,
      createdAtIso: '2026-12-20T10:00:00.000Z',
      data: sampleData,
      password: 'MinhaSenhaForte#2026',
    });

    expect(encoded.encrypted).toBe(true);
    expect(encoded.envelopeJson).not.toContain('150000');

    const wrongPwd = await decodeAndVerifyBackupEnvelope({
      envelopeJson: encoded.envelopeJson,
      currentSchemaVersion: APP_SCHEMA_VERSION,
      password: 'senha-errada',
    });
    expect(wrongPwd.ok).toBe(false);

    const rightPwd = await decodeAndVerifyBackupEnvelope({
      envelopeJson: encoded.envelopeJson,
      currentSchemaVersion: APP_SCHEMA_VERSION,
      password: 'MinhaSenhaForte#2026',
    });
    expect(rightPwd.ok).toBe(true);
    expect(rightPwd.data).toEqual(sampleData);

    // Adulteração de checksum em modo aberto deve falhar
    const plain = await encodeBackupEnvelope({
      appVersion: PRODUCT_VERSION,
      schemaVersion: APP_SCHEMA_VERSION,
      createdAtIso: '2026-12-20T10:00:00.000Z',
      data: sampleData,
    });
    const parsed = JSON.parse(plain.envelopeJson);
    parsed.plainData.locadecora_test_financeiro.saldoCents = 999999;
    const tampered = await decodeAndVerifyBackupEnvelope({
      envelopeJson: JSON.stringify(parsed),
      currentSchemaVersion: APP_SCHEMA_VERSION,
    });
    expect(tampered.ok).toBe(false);
  });

  it('recusa abrir backup de migração de banco mais nova que a versão instalada', async () => {
    const newerBackup = await encodeBackupEnvelope({
      appVersion: '2.5.0',
      schemaVersion: APP_SCHEMA_VERSION + 3,
      createdAtIso: '2027-02-01T12:00:00.000Z',
      data: { locadecora_futuro: true },
    });

    const res = await decodeAndVerifyBackupEnvelope({
      envelopeJson: newerBackup.envelopeJson,
      currentSchemaVersion: APP_SCHEMA_VERSION,
    });

    expect(res.ok).toBe(false);
    expect(res.error).toContain('estrutura mais nova');
  });

  it('cria backups mantendo limite N, cria backup de segurança antes de restaurar e simula 1.0.1', async () => {
    const store = useBackupStore.getState();
    store.updateSettings({ maxKeepCount: 3 });

    const b1 = await store.createFullBackup({ reason: 'manual', actorName: 'Teste' });
    const b2 = await store.createFullBackup({ reason: 'manual', actorName: 'Teste' });
    const b3 = await store.createFullBackup({ reason: 'manual', actorName: 'Teste' });
    const b4 = await store.createFullBackup({ reason: 'manual', actorName: 'Teste' });

    expect(b1.ok && b2.ok && b3.ok && b4.ok).toBe(true);
    expect(useBackupStore.getState().backups.length).toBe(3);

    const targetId = useBackupStore.getState().backups[1].id;
    const restored = await useBackupStore.getState().restoreBackup({
      backupId: targetId,
      actorName: 'Teste Restauração',
    });
    expect(restored.ok).toBe(true);
    expect(restored.safetyBackupId).toBeTruthy();
    expect(useBackupStore.getState().backups[0].reason).toBe('pre_restauracao');

    const sim = useBackupStore.getState().simulateTestUpdate('1.0.1');
    expect(sim.isSimulatedTest).toBe(true);
    expect(sim.assets.some((a) => a.name.endsWith('.exe'))).toBe(true);
    expect(sim.assets.some((a) => a.name.endsWith('.deb'))).toBe(true);

    const directRel = createSimulatedTestRelease('1.0.1');
    expect(directRel.tagName).toBe('v1.0.1');
  });
});

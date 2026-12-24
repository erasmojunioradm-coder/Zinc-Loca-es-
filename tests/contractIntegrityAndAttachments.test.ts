import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_INFO, DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import {
  extractAttachmentsFromStoredZip,
  extractSnapshotJsonFromStoredZip,
} from '../src/modules/backup/backupCryptoAndZip';
import { useBackupStore } from '../src/modules/backup/backupStore';
import { setRestoreWriteLock } from '../src/modules/backup/restoreLock';
import {
  isLegacyContractHash,
  isSha256Hex,
  sha256HexBytesSync,
} from '../src/modules/contratos/contractHash';
import { useContractsStore } from '../src/modules/contratos/contractsStore';
import {
  buildSignedAttachmentStorageKey,
  clearMemorySignedAttachmentsForTest,
  openOrDownloadSignedAttachment,
  readSignedAttachment,
  saveSignedAttachment,
  validateSignedAttachmentFile,
} from '../src/modules/contratos/signedAttachmentStorage';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';

describe('Tarefa 26 — Integridade SHA-256 e anexos reais de contratos', () => {
  beforeEach(() => {
    setRestoreWriteLock(false);
    clearMemorySignedAttachmentsForTest();
    useRentalsStore.getState().resetDemoRentals();
    useContractsStore.getState().resetDemoContracts();
  });

  afterEach(() => {
    setRestoreWriteLock(false);
    clearMemorySignedAttachmentsForTest();
  });

  it('gera SHA-256 real em signRentalContract e identifica hash legado sem alterar registros antigos', () => {
    const legacyRental = DEFAULT_RENTALS.find((r) => Boolean(r.hashContrato));
    expect(legacyRental).toBeDefined();
    expect(isLegacyContractHash(legacyRental?.hashContrato)).toBe(true);
    expect(isSha256Hex(legacyRental?.hashContrato)).toBe(false);

    // Registro antigo permanece intacto após reset/leitura
    const loadedLegacy = useRentalsStore.getState().rentals.find((r) => r.id === legacyRental!.id);
    expect(loadedLegacy?.hashContrato).toBe(legacyRental?.hashContrato);

    // Nova assinatura direta gera SHA-256 de 64 caracteres hexadecimais
    const unsigned = useRentalsStore.getState().rentals.find((r) => !r.contratoAssinado && r.status !== 'cancelada')!;
    useRentalsStore
      .getState()
      .signRentalContract(unsigned.id, 'Cliente A', 'ZiNC Decor', 'Operador');
    const updated = useRentalsStore.getState().rentals.find((r) => r.id === unsigned.id)!;
    expect(isSha256Hex(updated.hashContrato)).toBe(true);
    expect(isLegacyContractHash(updated.hashContrato)).toBe(false);
  });

  it('sincroniza exatamente o mesmo SHA-256 entre contractsStore e rentalsStore na assinatura e no anexo', () => {
    const rental = useRentalsStore
      .getState()
      .rentals.find((r) => !r.contratoAssinado && r.status !== 'cancelada')!;

    const doc = useContractsStore
      .getState()
      .generateFromRental(
        rental,
        'entrega_montagem',
        DEFAULT_COMPANY_INFO,
        undefined,
        DEFAULT_RENTAL_RULES,
        'Admin'
      );

    const signRes = useContractsStore.getState().signOnScreen(
      doc.id,
      {
        clienteNome: rental.clienteNome,
        clienteDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        empresaNome: 'ZiNC Decor',
        empresaDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
      'Admin'
    );

    expect(signRes.ok).toBe(true);
    expect(isSha256Hex(signRes.hashSha256)).toBe(true);

    const syncedRental = useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!;
    expect(syncedRental.hashContrato).toBe(signRes.hashSha256);
  });

  it('valida, persiste bytes reais do anexo assinado e inclui/restaura no backup ZIP sem senha', async () => {
    expect(validateSignedAttachmentFile('malware.exe', 120).ok).toBe(false);
    expect(validateSignedAttachmentFile('vazio.pdf', 0).ok).toBe(false);
    expect(validateSignedAttachmentFile('gigante.pdf', 16 * 1024 * 1024).ok).toBe(false);

    const pdfBytes = new TextEncoder().encode('%PDF-1.4\n% Contrato assinado ZiNC\n%%EOF');
    const storageKey = buildSignedAttachmentStorageKey('ctr-teste-1', 'contrato-assinado.pdf');
    const saved = await saveSignedAttachment({
      storageKey,
      fileName: 'contrato-assinado.pdf',
      mimeType: 'application/pdf',
      bytes: pdfBytes,
    });

    expect(saved.ok).toBe(true);
    expect(saved.sha256).toBe(sha256HexBytesSync(pdfBytes));

    const rental = useRentalsStore
      .getState()
      .rentals.find((r) => !r.contratoAssinado && r.status !== 'cancelada')!;
    const doc = useContractsStore
      .getState()
      .generateFromRental(
        rental,
        'retirada_cliente',
        DEFAULT_COMPANY_INFO,
        undefined,
        DEFAULT_RENTAL_RULES,
        'Admin'
      );
    const attached = useContractsStore
      .getState()
      .attachSignedExternalFile(doc.id, 'externa_govbr', 'contrato-assinado.pdf', pdfBytes.byteLength, 'Admin', {
        storageKey: saved.storageKey,
        mimeType: 'application/pdf',
        fileSha256: saved.sha256,
      });

    expect(attached.ok).toBe(true);
    const syncedRental = useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!;
    expect(syncedRental.hashContrato).toBe(attached.hashSha256);

    // Gera backup ZIP sem senha — o arquivo real deve estar em anexos-contratos/
    const backup = await useBackupStore.getState().createFullBackup({ reason: 'manual' });
    expect(backup.ok).toBe(true);
    expect(backup.zipBytes).toBeDefined();

    const extractedAttachments = extractAttachmentsFromStoredZip(backup.zipBytes!);
    expect(extractedAttachments).toHaveLength(1);
    expect(extractedAttachments[0].storageKey).toBe(storageKey);
    expect(extractedAttachments[0].fileName).toBe('contrato-assinado.pdf');
    expect(Array.from(extractedAttachments[0].bytes)).toEqual(Array.from(pdfBytes));

    // Simula perda dos arquivos locais e restaura a partir do ZIP
    clearMemorySignedAttachmentsForTest();
    expect((await readSignedAttachment(storageKey)).ok).toBe(false);

    const envelopeJson = extractSnapshotJsonFromStoredZip(backup.zipBytes!)!;
    const imported = await useBackupStore.getState().importExternalBackupJson({
      envelopeJson,
      zipAttachments: extractedAttachments,
      actorName: 'Teste',
    });
    expect(imported.ok).toBe(true);

    const restored = await readSignedAttachment(storageKey);
    expect(restored.ok).toBe(true);
    expect(restored.attachment?.fileName).toBe('contrato-assinado.pdf');
    expect(Array.from(restored.attachment!.bytes)).toEqual(Array.from(pdfBytes));
  });

  it('cifra anexos dentro do envelope AES-256 em backups com senha e restaura após descriptografar', async () => {
    const imgBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    const storageKey = buildSignedAttachmentStorageKey('ctr-teste-enc', 'assinatura.png');
    await saveSignedAttachment({
      storageKey,
      fileName: 'assinatura.png',
      mimeType: 'image/png',
      bytes: imgBytes,
    });

    const encBackup = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      password: 'SenhaForte!2026',
    });
    expect(encBackup.ok).toBe(true);
    expect(encBackup.zipBytes).toBeDefined();

    // Não expõe bytes em texto aberto dentro de anexos-contratos/ no ZIP criptografado
    expect(extractAttachmentsFromStoredZip(encBackup.zipBytes!)).toHaveLength(0);

    clearMemorySignedAttachmentsForTest();
    const envelopeJson = extractSnapshotJsonFromStoredZip(encBackup.zipBytes!)!;
    const imported = await useBackupStore.getState().importExternalBackupJson({
      envelopeJson,
      password: 'SenhaForte!2026',
      actorName: 'Teste',
    });
    expect(imported.ok).toBe(true);

    const restored = await readSignedAttachment(storageKey);
    expect(restored.ok).toBe(true);
    expect(restored.attachment?.fileName).toBe('assinatura.png');
    expect(Array.from(restored.attachment!.bytes)).toEqual(Array.from(imgBytes));
  });

  it('bloqueia leitura e abertura quando o SHA-256 do anexo diverge do esperado (anti-adulteração)', async () => {
    const originalBytes = new TextEncoder().encode('%PDF-1.4\n% Original\n%%EOF');
    const storageKey = buildSignedAttachmentStorageKey('ctr-tamper-1', 'assinado.pdf');
    const saved = await saveSignedAttachment({
      storageKey,
      fileName: 'assinado.pdf',
      mimeType: 'application/pdf',
      bytes: originalBytes,
    });
    expect(saved.ok).toBe(true);
    expect(saved.sha256).toBeDefined();

    // Sobrescreve os bytes no storage simulando adulteração externa fora do contrato
    await saveSignedAttachment({
      storageKey,
      fileName: 'assinado.pdf',
      mimeType: 'application/pdf',
      bytes: new TextEncoder().encode('%PDF-1.4\n% Alterado\n%%EOF'),
    });

    const readMismatch = await readSignedAttachment(storageKey, {
      fileName: 'assinado.pdf',
      expectedSha256: saved.sha256,
    });
    expect(readMismatch.ok).toBe(false);
    expect(readMismatch.error).toContain('SHA-256 divergente');

    const openMismatch = await openOrDownloadSignedAttachment(storageKey, {
      fileName: 'assinado.pdf',
      expectedSha256: saved.sha256,
    });
    expect(openMismatch.ok).toBe(false);
    expect(openMismatch.error).toContain('SHA-256 divergente');
  });
});

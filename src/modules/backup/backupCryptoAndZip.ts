import { BRAND_CONFIG } from '../../config/brand.config';
import { BACKUP_FORMAT, BACKUP_SNAPSHOT_FILENAME } from '../../config/storageKeys';
import { createStoredZip } from '../relatorios/exportHelpers';

export interface BackupEnvelope {
  format: typeof BACKUP_FORMAT;
  appVersion: string;
  schemaVersion: number;
  createdAtIso: string;
  encrypted: boolean;
  checksum: string;
  saltBase64?: string;
  ivBase64?: string;
  dataCipherBase64?: string;
  plainData?: Record<string, unknown>;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function computeFastShaLabel(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function deriveAesKey(password: string, saltBytes: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(saltBytes),
      iterations: 60_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encodeBackupEnvelope(input: {
  appVersion: string;
  schemaVersion: number;
  createdAtIso: string;
  data: Record<string, unknown>;
  password?: string;
}): Promise<{ envelopeJson: string; encrypted: boolean; checksum: string }> {
  const serializedData = JSON.stringify(input.data);
  const checksum = computeFastShaLabel(`${input.appVersion}|${input.schemaVersion}|${serializedData}`);

  if (input.password && input.password.trim().length > 0) {
    if (!globalThis.crypto?.subtle) {
      throw new Error(
        'Criptografia AES-256 indisponível neste ambiente. Não foi possível proteger o backup com senha.'
      );
    }
    const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(input.password.trim(), salt);
    const cipherBuf = await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(serializedData)
    );
    const envelope: BackupEnvelope = {
      format: BACKUP_FORMAT,
      appVersion: input.appVersion,
      schemaVersion: input.schemaVersion,
      createdAtIso: input.createdAtIso,
      encrypted: true,
      checksum,
      saltBase64: bytesToBase64(salt),
      ivBase64: bytesToBase64(iv),
      dataCipherBase64: bytesToBase64(new Uint8Array(cipherBuf)),
    };
    return { envelopeJson: JSON.stringify(envelope), encrypted: true, checksum };
  }

  const envelope: BackupEnvelope = {
    format: BACKUP_FORMAT,
    appVersion: input.appVersion,
    schemaVersion: input.schemaVersion,
    createdAtIso: input.createdAtIso,
    encrypted: false,
    checksum,
    plainData: input.data,
  };
  return { envelopeJson: JSON.stringify(envelope), encrypted: false, checksum };
}

export async function decodeAndVerifyBackupEnvelope(input: {
  envelopeJson: string;
  currentSchemaVersion: number;
  password?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  appVersion?: string;
  schemaVersion?: number;
  data?: Record<string, unknown>;
}> {
  try {
    const env = JSON.parse(input.envelopeJson) as Partial<BackupEnvelope>;
    if (env.format !== BACKUP_FORMAT || typeof env.schemaVersion !== 'number' || !env.appVersion) {
      return { ok: false, error: 'Arquivo de backup inválido ou corrompido.' };
    }

    // Regra permanente: versão mais antiga nunca abre banco de versão mais nova
    if (env.schemaVersion > input.currentSchemaVersion) {
      return {
        ok: false,
        error: `Este backup pertence a uma estrutura mais nova (#${env.schemaVersion}) que a versão instalada (#${input.currentSchemaVersion}). Atualize o ${BRAND_CONFIG.shortName} antes de restaurar.`,
      };
    }

    let plainObj: Record<string, unknown> | undefined;
    if (env.encrypted) {
      if (!input.password || !input.password.trim()) {
        return { ok: false, error: 'Este backup é protegido por senha AES-256. Informe a senha.' };
      }
      if (!env.saltBase64 || !env.ivBase64 || !env.dataCipherBase64) {
        return { ok: false, error: 'Dados criptografados incompletos no arquivo.' };
      }
      const key = await deriveAesKey(input.password.trim(), base64ToBytes(env.saltBase64));
      const ivBytes = base64ToBytes(env.ivBase64);
      const cipherBytes = base64ToBytes(env.dataCipherBase64);
      const decryptedBuf = await globalThis.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(ivBytes) },
        key,
        new Uint8Array(cipherBytes)
      );
      plainObj = JSON.parse(new TextDecoder().decode(decryptedBuf)) as Record<string, unknown>;
    } else {
      plainObj = env.plainData;
    }

    if (!plainObj || typeof plainObj !== 'object' || Array.isArray(plainObj)) {
      return { ok: false, error: 'Conteúdo do banco vazio ou inválido.' };
    }

    const expected = computeFastShaLabel(
      `${env.appVersion}|${env.schemaVersion}|${JSON.stringify(plainObj)}`
    );
    if (expected !== env.checksum) {
      return { ok: false, error: 'Falha na verificação de integridade (arquivo alterado ou danificado).' };
    }

    return {
      ok: true,
      appVersion: env.appVersion,
      schemaVersion: env.schemaVersion,
      data: plainObj,
    };
  } catch {
    return {
      ok: false,
      error: 'Não foi possível abrir o backup. Verifique se a senha está correta ou se o arquivo está íntegro.',
    };
  }
}

export interface ZipContractAttachmentEntry {
  storageKey: string;
  fileName: string;
  mimeType: string;
  savedAtIso: string;
  sha256: string;
  bytes: Uint8Array;
}

export function buildBackupZipBytes(input: {
  fileNameBase: string;
  envelopeJson: string;
  appVersion: string;
  schemaVersion: number;
  createdAtIso: string;
  attachments?: ZipContractAttachmentEntry[];
}): Uint8Array {
  const attachments = input.attachments ?? [];
  const manifest = JSON.stringify(
    {
      produto: BRAND_CONFIG.productName,
      versaoProduto: input.appVersion,
      migracaoBanco: input.schemaVersion,
      criadoEm: input.createdAtIso,
      arquivoBanco: BACKUP_SNAPSHOT_FILENAME,
      anexosContratos: attachments.map((a) => ({
        storageKey: a.storageKey,
        fileName: a.fileName,
        mimeType: a.mimeType,
        sizeBytes: a.bytes.byteLength,
        sha256: a.sha256,
        savedAtIso: a.savedAtIso,
      })),
    },
    null,
    2
  );
  const readme = `Backup ${BRAND_CONFIG.productName}\nGerado em: ${input.createdAtIso}\nVersão: v${input.appVersion}\nAnexos de contratos incluídos: ${attachments.length}\nPara restaurar, abra Administração > Backup e escolha Importar backup.\n`;
  const zipEntries: Array<{ name: string; content: string | Uint8Array }> = [
    { name: 'manifest.json', content: manifest },
    { name: BACKUP_SNAPSHOT_FILENAME, content: input.envelopeJson },
    { name: 'LEIAME.txt', content: readme },
    ...attachments.map((a) => ({
      name: `anexos-contratos/${a.storageKey}`,
      content: a.bytes,
    })),
  ];
  return createStoredZip(zipEntries);
}

/**
 * Extrai entradas de arquivo `.zip` gerado pelo LocaDecora Er. Jr (método STORE 0).
 */
function iterStoredZipEntries(
  zipBytes: Uint8Array,
  visitor: (fileName: string, contentBytes: Uint8Array) => boolean | void
): void {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  let offset = 0;
  while (offset + 30 <= zipBytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const flags = view.getUint16(offset + 6, true);
    const compression = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const uncompSize = view.getUint32(offset + 22, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    if (dataStart + compSize > zipBytes.length) break;
    const fileName = new TextDecoder().decode(zipBytes.subarray(nameStart, nameStart + nameLen));
    if (compression === 0 && (flags & 0x0008) === 0 && compSize === uncompSize) {
      const shouldStop = visitor(fileName, zipBytes.subarray(dataStart, dataStart + compSize));
      if (shouldStop) return;
    }
    offset = dataStart + compSize;
  }
}

/**
 * Extrai `locadecora-database-snapshot.json` de arquivos `.zip` gerados pelo LocaDecora Er. Jr
 * (método STORE 0, compatível offline com navegador e Node).
 */
export function extractSnapshotJsonFromStoredZip(zipBytes: Uint8Array): string | null {
  let result: string | null = null;
  iterStoredZipEntries(zipBytes, (fileName, contentBytes) => {
    if (fileName === BACKUP_SNAPSHOT_FILENAME) {
      result = new TextDecoder().decode(contentBytes);
      return true;
    }
  });
  return result;
}

/**
 * Extrai anexos de contratos (`anexos-contratos/*`) e metadados do `manifest.json` de um `.zip` do backup.
 */
export function extractAttachmentsFromStoredZip(
  zipBytes: Uint8Array
): ZipContractAttachmentEntry[] {
  const rawFiles = new Map<string, Uint8Array>();
  let manifestMeta: Array<{
    storageKey?: string;
    fileName?: string;
    mimeType?: string;
    savedAtIso?: string;
    sha256?: string;
  }> = [];

  iterStoredZipEntries(zipBytes, (fileName, contentBytes) => {
    if (fileName === 'manifest.json') {
      try {
        const parsed = JSON.parse(new TextDecoder().decode(contentBytes)) as {
          anexosContratos?: typeof manifestMeta;
        };
        if (Array.isArray(parsed.anexosContratos)) {
          manifestMeta = parsed.anexosContratos;
        }
      } catch (err) {
        console.warn('[LocaDecora Backup] manifest.json inválido ao extrair anexos do .zip.', err);
      }
      return;
    }
    if (fileName.startsWith('anexos-contratos/') && fileName.length > 'anexos-contratos/'.length) {
      const key = fileName.slice('anexos-contratos/'.length);
      if (!key.includes('/') && !key.includes('\\') && !key.includes('..')) {
        rawFiles.set(key, new Uint8Array(contentBytes));
      }
    }
  });

  const entries: ZipContractAttachmentEntry[] = [];
  for (const [storageKey, bytes] of rawFiles.entries()) {
    const meta = manifestMeta.find((m) => m.storageKey === storageKey);
    entries.push({
      storageKey,
      fileName: meta?.fileName || storageKey,
      mimeType: meta?.mimeType || 'application/octet-stream',
      savedAtIso: meta?.savedAtIso || new Date().toISOString(),
      sha256: meta?.sha256 || '',
      bytes,
    });
  }
  return entries;
}

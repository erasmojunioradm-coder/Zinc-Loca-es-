import { BRAND_CONFIG } from '../../config/brand.config';
import { SIGNED_ATTACHMENTS_IDB_NAME } from '../../config/storageKeys';
import { sha256HexBytesSync } from './contractHash';

export const SIGNED_ATTACHMENT_MAX_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

export interface StoredSignedAttachment {
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  savedAtIso: string;
  bytes: Uint8Array;
}

export interface SerializedSignedAttachment {
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  savedAtIso: string;
  contentBase64: string;
}

const IDB_NAME = SIGNED_ATTACHMENTS_IDB_NAME;
const IDB_STORE = 'files';

// Fallback em memória para ambientes sem Electron e sem IndexedDB (ex.: Node/Vitest)
const memoryFallback = new Map<string, StoredSignedAttachment>();

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function getSafeExtension(fileName: string): string {
  const clean = fileName.trim().toLowerCase();
  const idx = clean.lastIndexOf('.');
  if (idx < 0) return '';
  return clean.slice(idx);
}

export function sanitizeStorageKey(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(0, 140);
}

export function validateSignedAttachmentFile(
  fileName: string,
  sizeBytes: number
): { ok: boolean; ext?: string; error?: string } {
  const ext = getSafeExtension(fileName);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: 'Formato não permitido. Envie PDF ou imagem (PNG, JPG ou WEBP).',
    };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { ok: false, error: 'O arquivo selecionado está vazio.' };
  }
  if (sizeBytes > SIGNED_ATTACHMENT_MAX_BYTES) {
    return {
      ok: false,
      error: 'Arquivo muito grande. O limite máximo por contrato é 15 MB.',
    };
  }
  return { ok: true, ext };
}

export function buildSignedAttachmentStorageKey(contractId: string, fileName: string): string {
  const ext = getSafeExtension(fileName);
  const safeId = sanitizeStorageKey(contractId).replace(/\./g, '_');
  const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
  return `${safeId}_${Date.now()}${safeExt}`;
}

export function guessMimeTypeFromFileName(fileName: string): string {
  const ext = getSafeExtension(fileName);
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'application/octet-stream';
}

function hasElectronAttachmentBridge(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.zincDesktop?.saveSignedContractAttachment === 'function' &&
    typeof window.zincDesktop?.readSignedContractAttachment === 'function'
  );
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'storageKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha ao abrir IndexedDB de anexos.'));
  });
}

async function idbPut(entry: StoredSignedAttachment): Promise<void> {
  const db = await openIdb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({
        ...entry,
        bytes: new Uint8Array(entry.bytes),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Falha ao gravar anexo no IndexedDB.'));
    });
  } finally {
    db.close();
  }
}

async function idbGet(storageKey: string): Promise<StoredSignedAttachment | null> {
  const db = await openIdb();
  try {
    return await new Promise<StoredSignedAttachment | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(storageKey);
      req.onsuccess = () => {
        const raw = req.result as StoredSignedAttachment | undefined;
        if (!raw) {
          resolve(null);
          return;
        }
        resolve({
          ...raw,
          bytes: raw.bytes instanceof Uint8Array ? raw.bytes : new Uint8Array(raw.bytes),
        });
      };
      req.onerror = () => reject(req.error ?? new Error('Falha ao ler anexo do IndexedDB.'));
    });
  } finally {
    db.close();
  }
}

async function idbGetAll(): Promise<StoredSignedAttachment[]> {
  const db = await openIdb();
  try {
    return await new Promise<StoredSignedAttachment[]>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result ?? []) as StoredSignedAttachment[];
        resolve(
          list.map((raw) => ({
            ...raw,
            bytes: raw.bytes instanceof Uint8Array ? raw.bytes : new Uint8Array(raw.bytes),
          }))
        );
      };
      req.onerror = () => reject(req.error ?? new Error('Falha ao listar anexos do IndexedDB.'));
    });
  } finally {
    db.close();
  }
}

export async function saveSignedAttachment(input: {
  storageKey: string;
  fileName: string;
  mimeType?: string;
  bytes: Uint8Array;
  savedAtIso?: string;
}): Promise<{ ok: boolean; storageKey?: string; sha256?: string; sizeBytes?: number; error?: string }> {
  const check = validateSignedAttachmentFile(input.fileName, input.bytes.byteLength);
  if (!check.ok) {
    return { ok: false, error: check.error };
  }
  const safeKey = sanitizeStorageKey(input.storageKey);
  if (!safeKey) {
    return { ok: false, error: 'Identificador de anexo inválido.' };
  }
  const mimeType = input.mimeType?.trim() || guessMimeTypeFromFileName(input.fileName);
  const sha256 = sha256HexBytesSync(input.bytes);
  const savedAtIso = input.savedAtIso ?? new Date().toISOString();
  const entry: StoredSignedAttachment = {
    storageKey: safeKey,
    fileName: input.fileName.trim(),
    mimeType,
    sizeBytes: input.bytes.byteLength,
    sha256,
    savedAtIso,
    bytes: new Uint8Array(input.bytes),
  };

  if (hasElectronAttachmentBridge()) {
    const res = await window.zincDesktop!.saveSignedContractAttachment!({
      storageKey: safeKey,
      fileName: entry.fileName,
      mimeType,
      contentBase64: bytesToBase64(entry.bytes),
    });
    if (!res.ok) {
      return { ok: false, error: res.error || 'Falha ao gravar arquivo assinado no disco.' };
    }
    return { ok: true, storageKey: safeKey, sha256, sizeBytes: entry.sizeBytes };
  }

  if (hasIndexedDb()) {
    try {
      await idbPut(entry);
      return { ok: true, storageKey: safeKey, sha256, sizeBytes: entry.sizeBytes };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao salvar arquivo assinado no navegador.',
      };
    }
  }

  memoryFallback.set(safeKey, entry);
  return { ok: true, storageKey: safeKey, sha256, sizeBytes: entry.sizeBytes };
}

function verifyAttachmentIntegrity(
  attachment: StoredSignedAttachment,
  expectedSha256?: string
): { ok: boolean; attachment?: StoredSignedAttachment; error?: string } {
  const actualSha256 = sha256HexBytesSync(attachment.bytes);
  const normalized: StoredSignedAttachment = {
    ...attachment,
    sizeBytes: attachment.bytes.byteLength,
    sha256: actualSha256,
  };
  const expected = expectedSha256?.trim().toLowerCase();
  if (expected && actualSha256.toLowerCase() !== expected) {
    return {
      ok: false,
      error:
        `Alerta de integridade: o arquivo assinado foi modificado fora do ${BRAND_CONFIG.shortName} (SHA-256 divergente). Anexe novamente ou restaure de um backup válido.`,
    };
  }
  return { ok: true, attachment: normalized };
}

export async function readSignedAttachment(
  storageKey: string,
  metaFallback?: { fileName?: string; mimeType?: string; expectedSha256?: string }
): Promise<{ ok: boolean; attachment?: StoredSignedAttachment; error?: string }> {
  const safeKey = sanitizeStorageKey(storageKey);
  if (!safeKey) return { ok: false, error: 'Identificador de anexo inválido.' };

  if (hasElectronAttachmentBridge()) {
    const res = await window.zincDesktop!.readSignedContractAttachment!({ storageKey: safeKey });
    if (!res.ok || !res.contentBase64) {
      return { ok: false, error: res.error || 'Arquivo assinado não encontrado no disco.' };
    }
    const bytes = base64ToBytes(res.contentBase64);
    const fileName = res.fileName || metaFallback?.fileName || safeKey;
    return verifyAttachmentIntegrity(
      {
        storageKey: safeKey,
        fileName,
        mimeType: res.mimeType || metaFallback?.mimeType || guessMimeTypeFromFileName(fileName),
        sizeBytes: bytes.byteLength,
        sha256: sha256HexBytesSync(bytes),
        savedAtIso: new Date().toISOString(),
        bytes,
      },
      metaFallback?.expectedSha256
    );
  }

  if (hasIndexedDb()) {
    try {
      const entry = await idbGet(safeKey);
      if (!entry) return { ok: false, error: 'Arquivo assinado não encontrado localmente.' };
      return verifyAttachmentIntegrity(entry, metaFallback?.expectedSha256);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Erro ao ler arquivo assinado.',
      };
    }
  }

  const mem = memoryFallback.get(safeKey);
  if (!mem) return { ok: false, error: 'Arquivo assinado não encontrado.' };
  return verifyAttachmentIntegrity(mem, metaFallback?.expectedSha256);
}

export async function listAllSignedAttachments(): Promise<StoredSignedAttachment[]> {
  if (hasElectronAttachmentBridge() && typeof window.zincDesktop?.listSignedContractAttachments === 'function') {
    const res = await window.zincDesktop.listSignedContractAttachments();
    if (!res.ok || !Array.isArray(res.items)) return [];
    return res.items.map((item) => {
      const bytes = base64ToBytes(item.contentBase64);
      return {
        storageKey: sanitizeStorageKey(item.storageKey),
        fileName: item.fileName || item.storageKey,
        mimeType: item.mimeType || guessMimeTypeFromFileName(item.fileName || item.storageKey),
        sizeBytes: bytes.byteLength,
        sha256: sha256HexBytesSync(bytes),
        savedAtIso: item.savedAtIso || new Date().toISOString(),
        bytes,
      };
    });
  }

  if (hasIndexedDb()) {
    try {
      return await idbGetAll();
    } catch {
      return [];
    }
  }

  return Array.from(memoryFallback.values());
}

export async function openOrDownloadSignedAttachment(
  storageKey: string,
  metaFallback?: { fileName?: string; mimeType?: string; expectedSha256?: string }
): Promise<{ ok: boolean; mode?: 'desktop_open' | 'download'; error?: string }> {
  const safeKey = sanitizeStorageKey(storageKey);
  if (!safeKey) return { ok: false, error: 'Identificador de anexo inválido.' };

  if (
    typeof window !== 'undefined' &&
    typeof window.zincDesktop?.openSignedContractAttachment === 'function'
  ) {
    if (metaFallback?.expectedSha256?.trim() && hasElectronAttachmentBridge()) {
      const verified = await readSignedAttachment(safeKey, metaFallback);
      if (!verified.ok) {
        return {
          ok: false,
          error: verified.error || 'Falha na verificação de integridade do arquivo assinado.',
        };
      }
    }
    const res = await window.zincDesktop.openSignedContractAttachment({ storageKey: safeKey });
    if (res.ok) return { ok: true, mode: 'desktop_open' };
    return { ok: false, error: res.error || 'Não foi possível abrir o arquivo assinado.' };
  }

  const readRes = await readSignedAttachment(safeKey, metaFallback);
  if (!readRes.ok || !readRes.attachment) {
    return { ok: false, error: readRes.error || 'Arquivo assinado não encontrado.' };
  }

  if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
    const copy = new Uint8Array(readRes.attachment.bytes);
    const blob = new Blob([copy], { type: readRes.attachment.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = readRes.attachment.fileName || safeKey;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return { ok: true, mode: 'download' };
  }

  return { ok: true, mode: 'download' };
}

export function serializeSignedAttachments(
  items: StoredSignedAttachment[]
): SerializedSignedAttachment[] {
  return items.map((item) => ({
    storageKey: item.storageKey,
    fileName: item.fileName,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    sha256: item.sha256,
    savedAtIso: item.savedAtIso,
    contentBase64: bytesToBase64(item.bytes),
  }));
}

export async function restoreSerializedSignedAttachments(
  items: SerializedSignedAttachment[]
): Promise<number> {
  let restored = 0;
  for (const item of items) {
    if (!item || typeof item.storageKey !== 'string' || typeof item.contentBase64 !== 'string') {
      continue;
    }
    const bytes = base64ToBytes(item.contentBase64);
    const res = await saveSignedAttachment({
      storageKey: item.storageKey,
      fileName: item.fileName || item.storageKey,
      mimeType: item.mimeType,
      bytes,
      savedAtIso: item.savedAtIso,
    });
    if (res.ok) restored += 1;
  }
  return restored;
}

export function clearMemorySignedAttachmentsForTest(): void {
  memoryFallback.clear();
}

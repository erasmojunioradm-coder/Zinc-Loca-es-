import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface InstallerExpectedHash {
  value: string;
  type: 'sha256' | 'sha512';
}

export interface DownloadAndVerifyInstallerOptions {
  urlToDownload: string;
  targetFileName: string;
  downloadsDir: string;
  currentVersion: string;
  expectedHash?: InstallerExpectedHash;
  apiAssetUrl?: string;
  storedToken?: string | null;
  onStatus?: (stage: string, message: string, percent?: number) => void;
  connectTimeoutMs?: number;
  idleTimeoutMs?: number;
}

export const MAX_UPDATE_BYTES = 500 * 1024 * 1024; // 500 MB
export const DEFAULT_CONNECT_TIMEOUT_MS = 30_000;
export const DEFAULT_IDLE_TIMEOUT_MS = 60_000;

function formatTimeoutDuration(ms: number): string {
  if (ms >= 1000 && ms % 1000 === 0) {
    return `${ms / 1000}s`;
  }
  return `${ms}ms`;
}

export async function downloadAndVerifyInstallerFile(
  options: DownloadAndVerifyInstallerOptions
): Promise<string> {
  const {
    urlToDownload,
    targetFileName,
    downloadsDir,
    currentVersion,
    expectedHash,
    apiAssetUrl,
    storedToken,
    onStatus,
    connectTimeoutMs = DEFAULT_CONNECT_TIMEOUT_MS,
    idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS,
  } = options;

  const sendStatus = (stage: string, message: string, percent?: number) => {
    onStatus?.(stage, message, percent);
  };

  if (!fs.existsSync(downloadsDir)) {
    fs.mkdirSync(downloadsDir, { recursive: true });
  }
  const safeName = path.basename(targetFileName);
  const destPath = path.join(downloadsDir, safeName);
  const tempPath = path.join(downloadsDir, `${safeName}.${Date.now()}.tmp`);

  // 1. Verificação se hash oficial está presente (FAIL-CLOSED)
  if (!expectedHash?.value || !expectedHash.value.trim()) {
    throw new Error(
      'Instalação cancelada por segurança: o hash oficial de integridade da Release não está disponível. Por segurança, nenhum arquivo será executado.'
    );
  }

  sendStatus('downloading', `Baixando ${safeName} do GitHub Releases...`, 10);
  const useApiDownload = Boolean(storedToken && apiAssetUrl?.startsWith('https://api.github.com/'));
  const effectiveDownloadUrl = useApiDownload ? apiAssetUrl! : urlToDownload;
  const downloadHeaders: Record<string, string> = {
    'User-Agent': `LocaDecora-Desktop/${currentVersion}`,
  };
  if (useApiDownload && storedToken) {
    downloadHeaders.Accept = 'application/octet-stream';
    downloadHeaders.Authorization = `Bearer ${storedToken}`;
  }

  const abortController = new AbortController();
  let timeoutReason: 'connect' | 'idle' | null = null;
  let connectTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
    timeoutReason = 'connect';
    abortController.abort(
      new Error(
        `Tempo limite de resposta inicial excedido (${formatTimeoutDuration(connectTimeoutMs)} sem resposta do servidor).`
      )
    );
  }, connectTimeoutMs);
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  const clearConnectTimer = () => {
    if (connectTimer) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
  };
  const clearIdleTimer = () => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };
  const resetIdleTimer = () => {
    clearIdleTimer();
    idleTimer = setTimeout(() => {
      timeoutReason = 'idle';
      abortController.abort(
        new Error(
          `O download ficou parado por mais de ${formatTimeoutDuration(idleTimeoutMs)} sem receber dados e foi cancelado.`
        )
      );
    }, idleTimeoutMs);
  };

  let response: Response;
  try {
    response = await fetch(effectiveDownloadUrl, {
      headers: downloadHeaders,
      signal: abortController.signal,
    });
  } catch (err) {
    clearConnectTimer();
    clearIdleTimer();
    if (timeoutReason === 'connect') {
      throw new Error(
        `Tempo limite de resposta inicial excedido (${formatTimeoutDuration(connectTimeoutMs)} sem resposta do servidor).`
      );
    }
    throw err;
  }
  clearConnectTimer();

  if (!response.ok || !response.body) {
    clearIdleTimer();
    throw new Error(`Falha ao baixar instalador (HTTP ${response.status}).`);
  }

  const totalBytes = Number(response.headers.get('content-length') || 0);
  if (Number.isFinite(totalBytes) && totalBytes > MAX_UPDATE_BYTES) {
    clearIdleTimer();
    abortController.abort();
    throw new Error('O arquivo de atualização ultrapassa o limite máximo permitido (500 MB).');
  }

  const reader = response.body.getReader();
  const writeStream = fs.createWriteStream(tempPath);
  const hasher = crypto.createHash(expectedHash.type === 'sha256' ? 'sha256' : 'sha512');
  let received = 0;

  try {
    resetIdleTimer();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        resetIdleTimer();
        received += value.byteLength;
        if (received > MAX_UPDATE_BYTES) {
          throw new Error('O download excedeu o limite máximo permitido (500 MB) e foi cancelado.');
        }
        const chunkBuf = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
        hasher.update(chunkBuf);
        if (!writeStream.write(chunkBuf)) {
          await new Promise<void>((resolve, reject) => {
            writeStream.once('drain', resolve);
            writeStream.once('error', reject);
          });
          resetIdleTimer();
        }
        if (totalBytes > 0) {
          const pct = Math.min(92, Math.round((received / totalBytes) * 100));
          sendStatus('downloading', `Baixando ${safeName} (${pct}%)...`, pct);
        }
      }
    }
    clearIdleTimer();
    await new Promise<void>((resolve, reject) => {
      writeStream.end(() => resolve());
      writeStream.once('error', reject);
    });
  } catch (err) {
    clearIdleTimer();
    writeStream.destroy();
    if (fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {}
    }
    if (timeoutReason === 'idle') {
      throw new Error(
        `O download ficou parado por mais de ${formatTimeoutDuration(idleTimeoutMs)} sem receber dados e foi cancelado.`
      );
    }
    throw err;
  } finally {
    clearConnectTimer();
    clearIdleTimer();
    try {
      reader.releaseLock();
    } catch {}
  }

  if (received === 0) {
    if (fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {}
    }
    throw new Error('O arquivo baixado está vazio. Tente novamente.');
  }

  sendStatus('downloading', `Validando integridade criptográfica (${expectedHash.type.toUpperCase()})...`, 94);

  // 2. Validação Criptográfica do Hash
  let match = false;
  const expectedClean = expectedHash.value.trim();

  if (expectedHash.type === 'sha256') {
    const calculatedHash = hasher.digest('hex').toLowerCase();
    match = calculatedHash === expectedClean.toLowerCase();
  } else {
    const digestBuf = hasher.digest();
    const calculatedBase64 = digestBuf.toString('base64');
    const calculatedHex = digestBuf.toString('hex').toLowerCase();
    match = calculatedBase64 === expectedClean || calculatedHex === expectedClean.toLowerCase();
  }

  if (!match) {
    if (fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {}
    }
    throw new Error(
      `Falha crítica de integridade: o hash do instalador baixado não confere com o hash oficial da Release. O arquivo corrompido foi excluído do disco.`
    );
  }

  if (fs.existsSync(destPath)) {
    try {
      fs.unlinkSync(destPath);
    } catch {}
  }
  fs.renameSync(tempPath, destPath);
  sendStatus('downloading', `Instalador verificado com sucesso e salvo em ${destPath}`, 96);
  return destPath;
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CONNECT_TIMEOUT_MS,
  DEFAULT_IDLE_TIMEOUT_MS,
  MAX_UPDATE_BYTES,
  downloadAndVerifyInstallerFile,
} from '../electron/installerDownload';

function startLocalServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void
): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve, reject) => {
    const sockets = new Set<import('node:net').Socket>();
    const server = http.createServer(handler);
    server.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Falha ao obter porta do servidor local.'));
        return;
      }
      resolve({
        url: `http://127.0.0.1:${addr.port}/LocaDecora-Setup-test.exe`,
        close: () =>
          new Promise<void>((resClose) => {
            for (const socket of sockets) {
              socket.destroy();
            }
            server.close(() => resClose());
          }),
      });
    });
  });
}

describe('Download do instalador de atualização (timeout de resposta inicial vs inatividade)', () => {
  let tempDir: string;
  let activeServers: Array<{ close: () => Promise<void> }> = [];

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ld-installer-dl-'));
    activeServers = [];
  });

  afterEach(async () => {
    for (const s of activeServers) {
      await s.close().catch(() => {});
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('mantém os padrões de produção (30s conexão, 60s inatividade e limite de 500 MB)', () => {
    expect(DEFAULT_CONNECT_TIMEOUT_MS).toBe(30_000);
    expect(DEFAULT_IDLE_TIMEOUT_MS).toBe(60_000);
    expect(MAX_UPDATE_BYTES).toBe(500 * 1024 * 1024);
  });

  it('completa um download lento contínuo que ultrapassa o tempo total se continuar recebendo dados', async () => {
    const chunks = Array.from({ length: 6 }, (_, i) => Buffer.from(`chunk-${i}-dados-do-instalador|`));
    const fullBuffer = Buffer.concat(chunks);
    const expectedSha256 = crypto.createHash('sha256').update(fullBuffer).digest('hex');

    // Servidor responde rápido, mas envia 6 pacotes espaçados de 70ms (~420ms totais)
    // com janela de inatividade de 180ms e timeout inicial de 120ms:
    // o tempo total (~420ms) é bem maior que connectTimeoutMs (120ms) e idleTimeoutMs (180ms),
    // mas cada pacote chega dentro da janela de 180ms.
    const server = await startLocalServer((_req, res) => {
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(fullBuffer.length),
      });
      let idx = 0;
      const timer = setInterval(() => {
        if (idx >= chunks.length) {
          clearInterval(timer);
          res.end();
          return;
        }
        res.write(chunks[idx++]);
      }, 70);
      res.on('close', () => clearInterval(timer));
    });
    activeServers.push(server);

    const destPath = await downloadAndVerifyInstallerFile({
      urlToDownload: server.url,
      targetFileName: 'LocaDecora-Setup-test.exe',
      downloadsDir: tempDir,
      currentVersion: '1.30.8',
      expectedHash: { value: expectedSha256, type: 'sha256' },
      connectTimeoutMs: 120,
      idleTimeoutMs: 180,
    });

    expect(fs.existsSync(destPath)).toBe(true);
    expect(fs.readFileSync(destPath)).toEqual(fullBuffer);
    const leftovers = fs.readdirSync(tempDir).filter((f) => f.endsWith('.tmp'));
    expect(leftovers).toHaveLength(0);
  });

  it('cancela e limpa arquivo temporário quando o download fica parado sem enviar dados', async () => {
    const firstChunk = Buffer.from('inicio-do-instalador-travado');
    const fakeSha256 = crypto.createHash('sha256').update(firstChunk).digest('hex');

    const server = await startLocalServer((_req, res) => {
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(firstChunk.length + 1024),
      });
      res.write(firstChunk);
      // Para de enviar dados propositalmente sem fechar a conexão
    });
    activeServers.push(server);

      await expect(
      downloadAndVerifyInstallerFile({
        urlToDownload: server.url,
        targetFileName: 'LocaDecora-Setup-travado.exe',
        downloadsDir: tempDir,
        currentVersion: '1.30.8',
        expectedHash: { value: fakeSha256, type: 'sha256' },
        connectTimeoutMs: 150,
        idleTimeoutMs: 160,
      })
    ).rejects.toThrow('sem receber dados');

    const files = fs.readdirSync(tempDir);
    expect(files).toHaveLength(0);
  });

  it('cancela se o servidor demorar além do prazo inicial para começar a responder', async () => {
    let responseTimer: NodeJS.Timeout | null = null;
    const server = await startLocalServer((_req, res) => {
      responseTimer = setTimeout(() => {
        if (!res.destroyed) {
          res.writeHead(200);
          res.end('tarde-demais');
        }
      }, 400);
      res.on('close', () => {
        if (responseTimer) clearTimeout(responseTimer);
      });
    });
    activeServers.push(server);

    await expect(
      downloadAndVerifyInstallerFile({
        urlToDownload: server.url,
        targetFileName: 'LocaDecora-Setup-lento-connect.exe',
        downloadsDir: tempDir,
        currentVersion: '1.30.8',
        expectedHash: {
          value: crypto.createHash('sha256').update('x').digest('hex'),
          type: 'sha256',
        },
        connectTimeoutMs: 100,
        idleTimeoutMs: 500,
      })
    ).rejects.toThrow('resposta inicial excedido');

    if (responseTimer) clearTimeout(responseTimer);
    expect(fs.readdirSync(tempDir)).toHaveLength(0);
  });

  it('mantém bloqueio para arquivo acima de 500 MB e validação obrigatória de hash (fail-closed)', async () => {
    const body = Buffer.from('instalador-valido-123');
    const server = await startLocalServer((_req, res) => {
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(MAX_UPDATE_BYTES + 1),
      });
      res.end(body);
    });
    activeServers.push(server);

    // Sem hash oficial -> fail-closed
    await expect(
      downloadAndVerifyInstallerFile({
        urlToDownload: server.url,
        targetFileName: 'LocaDecora-Setup-semhash.exe',
        downloadsDir: tempDir,
        currentVersion: '1.30.8',
        expectedHash: undefined,
      })
    ).rejects.toThrow('hash oficial');

    // Acima de 500 MB -> rejeitado
    await expect(
      downloadAndVerifyInstallerFile({
        urlToDownload: server.url,
        targetFileName: 'LocaDecora-Setup-gigante.exe',
        downloadsDir: tempDir,
        currentVersion: '1.30.8',
        expectedHash: {
          value: crypto.createHash('sha256').update(body).digest('hex'),
          type: 'sha256',
        },
      })
    ).rejects.toThrow('500 MB');

    // Hash inválido -> remove arquivo temporário e falha
    const validServer = await startLocalServer((_req, res) => {
      res.writeHead(200, { 'Content-Length': String(body.length) });
      res.end(body);
    });
    activeServers.push(validServer);

    await expect(
      downloadAndVerifyInstallerFile({
        urlToDownload: validServer.url,
        targetFileName: 'LocaDecora-Setup-corrompido.exe',
        downloadsDir: tempDir,
        currentVersion: '1.30.8',
        expectedHash: {
          value: '0'.repeat(64),
          type: 'sha256',
        },
      })
    ).rejects.toThrow('Falha crítica de integridade');

    expect(fs.readdirSync(tempDir)).toHaveLength(0);
  });
});

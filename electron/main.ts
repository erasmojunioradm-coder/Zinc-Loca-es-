/**
 * Processo principal do Electron — ZiNC Decor & Festas (Prompts 1 e 22).
 * Segurança: contextIsolation=true, nodeIntegration=false, sandbox=true,
 * sem menu padrão, bloqueio de segunda instância, CSP restritiva,
 * bloqueio de navegação externa, DevTools desativado em produção e SQLite parametrizado.
 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, session, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { z } from 'zod';
import {
  ALLOWED_REPO_CHANNELS,
  WindowActionSchema,
  SecretSetPayloadSchema,
  SecretKeyPayloadSchema,
  UpdateCheckPayloadSchema,
  UpdateInstallPayloadSchema,
  ExtraFolderBackupSchema,
  ReadBackupFileSchema,
  ContractAttachmentKeySchema,
  ContractAttachmentSaveSchema,
  WhatsAppSendPayloadSchema,
  RepoCreatePayloadSchema,
  RepoGetByIdPayloadSchema,
  RepoListPayloadSchema,
  RepoNextNumberPayloadSchema,
  RepoSoftDeletePayloadSchema,
  RepoUpdatePayloadSchema,
  ModuleStorageKeyPayloadSchema,
  SaveModuleStatePayloadSchema,
  CreateSafetySnapshotPayloadSchema,
  RestoreSafetySnapshotPayloadSchema,
  RecordMigrationAuditPayloadSchema,
} from './ipcSchemas';

import { SecretsVaultManager } from './secretsVault';
import { SqliteDatabaseManager } from './sqliteBridge';
import { APP_UPDATE_CONFIG } from '../src/config/app.config';
import { buildInitialSqliteDdl, ZINC_TABLES } from '../src/data/schema';
import {
  extractSha512FromBuilderYml,
  isRemoteVersionNewer,
  normalizeVersion,
} from '../src/shared/utils/semver';
import { ZINC_SCHEMA_VERSION, ZINC_VERSION } from '../src/version';

function getInstalledDesktopVersion(): string {
  try {
    const raw = app.getVersion();
    if (raw && raw.trim()) {
      return normalizeVersion(raw);
    }
  } catch {
    // Fallback antes de ready
  }
  return normalizeVersion(ZINC_VERSION);
}

const isDev = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;
let dbManager: SqliteDatabaseManager | null = null;

// Bloqueio de segunda instância
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

let secretsVault: SecretsVaultManager | null = null;

function getDbFilePath(): string {
  const userDataDir = app.getPath('userData');
  const dbDir = path.join(userDataDir, 'data');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  return path.join(dbDir, 'zinc.sqlite');
}

function getDbManager(): SqliteDatabaseManager {
  if (!dbManager) {
    dbManager = new SqliteDatabaseManager(getDbFilePath());
  }
  return dbManager;
}

function getSecretsVault(): SecretsVaultManager {
  if (!secretsVault) {
    const vaultPath = path.join(app.getPath('userData'), 'data', 'secrets.enc.json');
    secretsVault = new SecretsVaultManager(vaultPath, {
      isEncryptionAvailable: () => safeStorage.isEncryptionAvailable(),
      encryptString: (plain) => safeStorage.encryptString(plain),
      decryptString: (buf) => safeStorage.decryptString(buf),
    });
  }
  return secretsVault;
}

function resolveWindowIcon(): string | undefined {
  const candidates = [
    path.join(__dirname, '../build/icon.png'),
    path.join(process.resourcesPath ?? '', 'build/icon.png'),
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}

function resolvePreloadPath(): string {
  const candidates = app.isPackaged
    ? [
        path.join(__dirname, 'preload.cjs'),
        path.join(app.getAppPath(), 'dist-electron/preload.cjs'),
        path.join(process.resourcesPath ?? '', 'app.asar/dist-electron/preload.cjs'),
        path.join(process.resourcesPath ?? '', 'dist-electron/preload.cjs'),
      ]
    : [
        path.join(__dirname, 'preload.cjs'),
        path.resolve(process.cwd(), 'dist-electron/preload.cjs'),
      ];
  return candidates.find((p) => p && fs.existsSync(p)) ?? path.join(__dirname, 'preload.cjs');
}

function applySecurityPolicies(): void {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "img-src 'self' data: blob:",
      "connect-src 'self' https://api.github.com https://viacep.com.br",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ');

    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });

  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });
}

function writeRotatingErrorLog(source: string, err: unknown): { source: string; message: string; stack?: string } {
  const message = err instanceof Error ? err.message : String(err);
  const stack = err instanceof Error ? err.stack : undefined;
  try {
    const logsDir = path.join(app.getPath('userData'), 'logs');
    if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

    const today = new Date().toISOString().slice(0, 10);
    const logFile = path.join(logsDir, `zinc-errors-${today}.log`);
    const entry = `[${new Date().toISOString()}] [${source}] ${message}\n${stack ?? ''}\n---\n`;
    fs.appendFileSync(logFile, entry, 'utf8');

    const cutoff = Date.now() - 30 * 86_400_000;
    const maxTotalBytes = 20 * 1024 * 1024; // Teto de 20 MB

    const files = fs.readdirSync(logsDir).filter((f) => f.startsWith('zinc-errors-') && f.endsWith('.log'));

    // 1. Remove por retenção de 30 dias
    for (const file of files) {
      const fullPath = path.join(logsDir, file);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.mtimeMs < cutoff) {
          fs.unlinkSync(fullPath);
        }
      } catch {}
    }

    // 2. Verifica teto de tamanho total (20 MB), removendo os mais antigos se necessário
    let remainingFiles = fs
      .readdirSync(logsDir)
      .filter((f) => f.startsWith('zinc-errors-') && f.endsWith('.log'))
      .map((f) => {
        const fullPath = path.join(logsDir, f);
        let mtimeMs = 0;
        let size = 0;
        try {
          const st = fs.statSync(fullPath);
          mtimeMs = st.mtimeMs;
          size = st.size;
        } catch {}
        return { file: f, fullPath, mtimeMs, size };
      })
      .sort((a, b) => a.mtimeMs - b.mtimeMs); // Mais antigos primeiro

    let totalBytes = remainingFiles.reduce((sum, f) => sum + f.size, 0);
    while (totalBytes > maxTotalBytes && remainingFiles.length > 0) {
      const oldest = remainingFiles.shift()!;
      try {
        if (fs.existsSync(oldest.fullPath)) {
          fs.unlinkSync(oldest.fullPath);
          totalBytes -= oldest.size;
        }
      } catch {
        break;
      }
    }
  } catch {
    // Nunca travar o processo principal ao tentar gravar log
  }
  return { source, message, stack };
}


function reportMainError(source: string, err: unknown): void {
  const payload = writeRotatingErrorLog(source, err);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('zinc:error:main', payload);
  }
}

process.on('uncaughtException', (err) => {
  reportMainError('Electron (uncaughtException)', err);
});

process.on('unhandledRejection', (reason) => {
  reportMainError('Electron (unhandledRejection)', reason);
});

function createWindow(): void {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    title: `ZiNC Decor e Festas v${getInstalledDesktopVersion()}`,
    icon: resolveWindowIcon(),
    frame: false,
    minimizable: true,
    maximizable: true,
    closable: true,
    show: false,
    minWidth: 1280,
    minHeight: 720,
    backgroundColor: '#F4F3FA',
    webPreferences: {
      preload: resolvePreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: isDev,
    },
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    reportMainError(
      'Electron (render-process-gone)',
      new Error(`A janela fechou ou travou inesperadamente (${details.reason}).`)
    );
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const allowedPrefixes = [
      'https://wa.me/',
      'https://github.com/',
      'https://maps.google.com/',
      'https://www.google.com/maps/',
    ];
    if (allowedPrefixes.some((prefix) => url.startsWith(prefix))) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const appOrigin = isDev ? 'http://localhost:3000' : 'file://';
    if (!targetUrl.startsWith(appOrigin)) {
      event.preventDefault();
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.maximize();
    mainWindow?.show();
  });

  if (isDev) {
    void mainWindow.loadURL('http://localhost:3000');
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const HardDeletePayloadSchema = z.object({
  table: RepoGetByIdPayloadSchema.shape.table,
  id: RepoGetByIdPayloadSchema.shape.id,
});

function assertAuthorizedSender(
  event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent
): void {
  if (!mainWindow || mainWindow.isDestroyed() || event.sender !== mainWindow.webContents) {
    throw new Error('Acesso negado: origem IPC não autorizada.');
  }
}

function resolveTargetWindow(sender?: Electron.WebContents): BrowserWindow | null {
  if (!mainWindow || mainWindow.isDestroyed() || (sender && sender !== mainWindow.webContents)) {
    return null;
  }
  return mainWindow;
}

function registerIpcHandlers(): void {
  ipcMain.on('zinc:window:minimize', (event) => {
    const win = resolveTargetWindow(event.sender);
    win?.minimize();
  });

  ipcMain.on('zinc:window:maximize', (event) => {
    const win = resolveTargetWindow(event.sender);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });

  ipcMain.on('zinc:window:close', (event) => {
    const win = resolveTargetWindow(event.sender);
    if (!win) return;
    win.close();
  });

  ipcMain.handle('zinc:window:action', (event, rawAction: unknown) => {
    assertAuthorizedSender(event);
    const action = WindowActionSchema.parse(rawAction);
    const win = resolveTargetWindow(event.sender);
    if (!win) return;
    if (action === 'minimize') win.minimize();
    if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    }
    if (action === 'close') win.close();
  });

  ipcMain.handle('zinc:app:info', (event) => {
    assertAuthorizedSender(event);
    return {
      version: getInstalledDesktopVersion(),
      platform: process.platform,
      userDataPath: app.getPath('userData'),
      dbPath: getDbFilePath(),
      schemaVersion: ZINC_SCHEMA_VERSION,
      tables: ZINC_TABLES.length,
      ddlReady: buildInitialSqliteDdl().length > 0,
    };
  });

  ipcMain.handle('zinc:secrets:set', (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const parsed = SecretSetPayloadSchema.parse(rawPayload);
    return getSecretsVault().setSecret(parsed.key, parsed.value);
  });

  ipcMain.handle('zinc:secrets:status', (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const parsed = SecretKeyPayloadSchema.parse(rawPayload);
    return getSecretsVault().getStatus(parsed.key);
  });

  ipcMain.handle('zinc:secrets:delete', (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const parsed = SecretKeyPayloadSchema.parse(rawPayload);
    return getSecretsVault().deleteSecret(parsed.key);
  });

  ipcMain.handle('zinc:backup:saveExtraFolder', async (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const payload = ExtraFolderBackupSchema.parse(rawPayload);
    const targetDir = path.normalize(payload.targetDirectory.trim());
    if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
      return { ok: false, error: 'O diretório de destino não existe ou não é uma pasta válida.' };
    }
    const safeFileName = path.basename(payload.fileName);
    const finalPath = path.join(targetDir, safeFileName);
    const tempPath = path.join(targetDir, `${safeFileName}.${Date.now()}.tmp`);
    try {
      const buffer = Buffer.from(payload.zipBase64, 'base64');
      fs.writeFileSync(tempPath, buffer);
      fs.renameSync(tempPath, finalPath);
      return { ok: true, savedPath: finalPath };
    } catch (err) {
      if (fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch {}
      }
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `Falha ao gravar backup no diretório externo: ${message}` };
    }
  });

  ipcMain.handle('zinc:backup:selectFolder', async (event) => {
    assertAuthorizedSender(event);
    try {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return { ok: false, error: 'Janela principal indisponível para abrir o seletor de pastas.' };
      }
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Escolher pasta para salvar os backups do ZiNC',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { ok: false, canceled: true };
      }
      return { ok: true, path: result.filePaths[0] };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `Não foi possível abrir o seletor de pastas: ${message}` };
    }
  });

  ipcMain.handle('zinc:backup:readFile', async (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const payload = ReadBackupFileSchema.parse(rawPayload);
    const resolved = path.resolve(payload.filePath.trim());
    try {
      if (!fs.existsSync(resolved)) {
        return { ok: false, error: 'Arquivo de backup não encontrado na pasta configurada.' };
      }
      const stat = fs.statSync(resolved);
      if (!stat.isFile()) {
        return { ok: false, error: 'O caminho informado não é um arquivo válido.' };
      }
      if (stat.size > 50 * 1024 * 1024) {
        return { ok: false, error: 'Arquivo de backup excede o limite de segurança de 50 MB.' };
      }
      const buf = fs.readFileSync(resolved);
      return { ok: true, zipBase64: buf.toString('base64') };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `Falha ao ler arquivo de backup: ${message}` };
    }
  });

  const getSignedAttachmentsDir = (): string => {
    const dir = path.join(app.getPath('userData'), 'contratos-assinados');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
  };

  const resolveAttachmentPathSafe = (storageKey: string): string | null => {
    const dir = path.resolve(getSignedAttachmentsDir());
    const safeName = path.basename(storageKey);
    const resolved = path.resolve(path.join(dir, safeName));
    if (!resolved.startsWith(`${dir}${path.sep}`)) return null;
    return resolved;
  };

  ipcMain.handle('zinc:contract:saveAttachment', async (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const payload = ContractAttachmentSaveSchema.parse(rawPayload);
    const filePath = resolveAttachmentPathSafe(payload.storageKey);
    if (!filePath) {
      return { ok: false, error: 'Caminho de destino inválido.' };
    }
    const buffer = Buffer.from(payload.contentBase64, 'base64');
    if (buffer.byteLength <= 0 || buffer.byteLength > 15 * 1024 * 1024) {
      return { ok: false, error: 'Tamanho de arquivo inválido (limite máximo: 15 MB).' };
    }
    const tempPath = `${filePath}.${Date.now()}.tmp`;
    try {
      fs.writeFileSync(tempPath, buffer);
      fs.renameSync(tempPath, filePath);
      const metaPath = `${filePath}.meta.json`;
      fs.writeFileSync(
        metaPath,
        JSON.stringify({
          storageKey: path.basename(filePath),
          fileName: path.basename(payload.fileName),
          mimeType: payload.mimeType,
          sizeBytes: buffer.byteLength,
          savedAtIso: new Date().toISOString(),
        }),
        'utf-8'
      );
      return { ok: true, storageKey: path.basename(filePath) };
    } catch (err) {
      if (fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch {}
      }
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `Falha ao salvar anexo em disco: ${message}` };
    }
  });

  ipcMain.handle('zinc:contract:readAttachment', async (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const payload = ContractAttachmentKeySchema.parse(rawPayload);
    const filePath = resolveAttachmentPathSafe(payload.storageKey);
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: 'Arquivo assinado não encontrado em disco.' };
    }
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size > 15 * 1024 * 1024) {
        return { ok: false, error: 'Arquivo assinado inválido ou acima do limite.' };
      }
      const buf = fs.readFileSync(filePath);
      let fileName = path.basename(filePath);
      let mimeType = 'application/octet-stream';
      const metaPath = `${filePath}.meta.json`;
      if (fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as {
            fileName?: string;
            mimeType?: string;
          };
          if (meta.fileName) fileName = meta.fileName;
          if (meta.mimeType) mimeType = meta.mimeType;
        } catch {}
      }
      return {
        ok: true,
        fileName,
        mimeType,
        contentBase64: buf.toString('base64'),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `Falha ao ler anexo em disco: ${message}` };
    }
  });

  ipcMain.handle('zinc:contract:listAttachments', async (event) => {
    assertAuthorizedSender(event);
    try {
      const dir = getSignedAttachmentsDir();
      const files = fs
        .readdirSync(dir)
        .filter((f) => !f.endsWith('.meta.json') && !f.endsWith('.tmp'));
      const items: Array<{
        storageKey: string;
        fileName: string;
        mimeType: string;
        savedAtIso: string;
        contentBase64: string;
      }> = [];
      for (const name of files) {
        const parsed = ContractAttachmentKeySchema.safeParse({ storageKey: name });
        if (!parsed.success) continue;
        const filePath = resolveAttachmentPathSafe(name);
        if (!filePath || !fs.existsSync(filePath)) continue;
        const stat = fs.statSync(filePath);
        if (!stat.isFile() || stat.size > 15 * 1024 * 1024) continue;
        let fileName = name;
        let mimeType = 'application/octet-stream';
        let savedAtIso = stat.mtime.toISOString();
        const metaPath = `${filePath}.meta.json`;
        if (fs.existsSync(metaPath)) {
          try {
            const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as {
              fileName?: string;
              mimeType?: string;
              savedAtIso?: string;
            };
            if (meta.fileName) fileName = meta.fileName;
            if (meta.mimeType) mimeType = meta.mimeType;
            if (meta.savedAtIso) savedAtIso = meta.savedAtIso;
          } catch {}
        }
        items.push({
          storageKey: name,
          fileName,
          mimeType,
          savedAtIso,
          contentBase64: fs.readFileSync(filePath).toString('base64'),
        });
      }
      return { ok: true, items };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `Falha ao listar anexos em disco: ${message}` };
    }
  });

  ipcMain.handle('zinc:contract:openAttachment', async (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const payload = ContractAttachmentKeySchema.parse(rawPayload);
    const filePath = resolveAttachmentPathSafe(payload.storageKey);
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: 'Arquivo assinado não encontrado em disco.' };
    }
    const openErr = await shell.openPath(filePath);
    if (openErr) {
      return { ok: false, error: `Não foi possível abrir o arquivo: ${openErr}` };
    }
    return { ok: true };
  });

  ipcMain.handle('zinc:whatsapp:status', (event) => {
    assertAuthorizedSender(event);
    const apiVersion = (process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
    const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
    const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
    const configured = Boolean(phoneNumberId && accessToken);
    const phoneNumberIdMasked =
      phoneNumberId.length >= 4
        ? `${'*'.repeat(Math.max(0, phoneNumberId.length - 4))}${phoneNumberId.slice(-4)}`
        : phoneNumberId
          ? '****'
          : null;

    return {
      configured,
      apiVersion,
      phoneNumberIdMasked,
    };
  });

  ipcMain.handle('zinc:whatsapp:send', async (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const parsed = WhatsAppSendPayloadSchema.parse(rawPayload);
    const apiVersion = (process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
    const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
    const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();

    if (!phoneNumberId || !accessToken) {
      return {
        ok: false,
        configured: false,
        error:
          'API Oficial do WhatsApp não configurada no ambiente desktop (WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN ausentes).',
      };
    }

    const digits = parsed.phone.replace(/\D/g, '');
    const to = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
    if (to.length < 12 || to.length > 15) {
      return {
        ok: false,
        error: 'Telefone inválido para padrão internacional E.164 (ex.: +55 DDD + número).',
      };
    }

    const graphBody = parsed.templateName
      ? {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'template',
          template: {
            name: parsed.templateName,
            language: { code: parsed.languageCode || 'pt_BR' },
            ...(parsed.templateParams && parsed.templateParams.length > 0
              ? {
                  components: [
                    {
                      type: 'body',
                      parameters: parsed.templateParams.map((text) => ({
                        type: 'text',
                        text,
                      })),
                    },
                  ],
                }
              : {}),
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'text',
          text: {
            preview_url: false,
            body: parsed.message,
          },
        };

    const endpoint = `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(phoneNumberId)}/messages`;

    try {
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(graphBody),
      });

      const payload = (await upstream.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };

      if (!upstream.ok) {
        return {
          ok: false,
          error: payload.error?.message || `Erro HTTP ${upstream.status} na Meta Cloud API.`,
        };
      }

      return {
        ok: true,
        messageId: payload.messages?.[0]?.id,
        status: 'sent',
      };
    } catch {
      return {
        ok: false,
        error: 'Falha de comunicação com os servidores da Meta WhatsApp Cloud API.',
      };
    }
  });

  ipcMain.handle('zinc:update:check', async (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const payload = UpdateCheckPayloadSchema.parse(rawPayload);
    const currentVersion = getInstalledDesktopVersion();
    const storedToken = payload.useStoredToken
      ? getSecretsVault().getSecretForMainProcess('github_update_token')
      : null;
    try {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': `ZiNC-Desktop/${currentVersion}`,
      };
      if (storedToken) {
        headers.Authorization = `Bearer ${storedToken}`;
      }
      const response = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(payload.owner)}/${encodeURIComponent(payload.repo)}/releases/latest`,
        { headers }
      );
      if (!response.ok) {
        return {
          status: response.status === 404 ? ('up_to_date' as const) : ('error' as const),
          currentVersion,
          message:
            response.status === 404
              ? `Você já está na versão mais recente (v${currentVersion}).`
              : `O GitHub respondeu com código ${response.status}.`,
        };
      }
      const raw = (await response.json()) as {
        tag_name?: string;
        published_at?: string;
        body?: string;
        html_url?: string;
        assets?: Array<{
          name: string;
          size?: number;
          browser_download_url: string;
        }>;
      };
      const remoteVersion = normalizeVersion(raw.tag_name ?? '');
      if (isRemoteVersionNewer(remoteVersion, currentVersion)) {
        const assets = (raw.assets ?? []).map((a) => ({
          name: a.name,
          sizeBytes: a.size ?? 0,
          downloadUrl: a.browser_download_url,
          platform: a.name.endsWith('.exe')
            ? ('windows' as const)
            : a.name.endsWith('.deb')
            ? ('linux' as const)
            : ('other' as const),
        }));
        return {
          status: 'update_available' as const,
          currentVersion,
          remoteVersion,
          message: `Nova versão v${remoteVersion} disponível!`,
          release: {
            tagName: (raw.tag_name ?? '').trim() || `v${remoteVersion}`,
            version: remoteVersion,
            publishedAtIso: raw.published_at ?? new Date().toISOString(),
            publishedAtLabel: raw.published_at
              ? new Date(raw.published_at).toLocaleDateString('pt-BR')
              : 'Recente',
            totalSizeBytes: assets.reduce((sum, a) => sum + a.sizeBytes, 0),
            releaseNotes: raw.body?.trim() || 'Melhorias de estabilidade e correções.',
            htmlUrl:
              raw.html_url ?? `https://github.com/${payload.owner}/${payload.repo}/releases`,
            assets,
          },
        };
      }
      return {
        status: 'up_to_date' as const,
        currentVersion,
        remoteVersion,
        message: `Você já está na versão mais recente (v${currentVersion}).`,
      };
    } catch {
      return {
        status: 'error' as const,
        currentVersion,
        message: 'Não foi possível consultar o GitHub no momento.',
      };
    }
  });

  ipcMain.handle('zinc:update:install', async (event, rawPayload: unknown) => {
    assertAuthorizedSender(event);
    const payload = UpdateInstallPayloadSchema.parse(rawPayload);
    const currentVersion = getInstalledDesktopVersion();
    const storedToken = payload.useStoredToken
      ? getSecretsVault().getSecretForMainProcess('github_update_token')
      : null;
    const sendStatus = (stage: string, message: string, percent?: number) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('zinc:update:status', { stage, message, percent });
      }
    };

    if (!isRemoteVersionNewer(payload.version, currentVersion)) {
      const upToDateMsg = `Você já está na versão mais recente (v${currentVersion}).`;
      sendStatus('ready', upToDateMsg, 100);
      return {
        ok: false,
        mode: process.platform === 'linux' ? ('linux_deb' as const) : ('windows_updater' as const),
        error: upToDateMsg,
      };
    }

    const repoOwner = payload.owner || APP_UPDATE_CONFIG.githubOwner;
    const repoName = payload.repo || APP_UPDATE_CONFIG.githubRepo;

    type GithubReleaseAsset = {
      name: string;
      url?: string;
      browser_download_url: string;
      digest?: string;
    };

    // Busca os metadados da Release mais recente na API do GitHub para obter digest, latest.yml e latest-linux.yml
    let releaseAssets: GithubReleaseAsset[] = [];
    let latestYmlSha512: string | undefined = undefined;
    let latestLinuxYmlSha512: string | undefined = undefined;

    const fetchReleaseYmlText = async (asset: GithubReleaseAsset | undefined): Promise<string | null> => {
      if (!asset) return null;
      const useApiUrl = Boolean(storedToken && asset.url?.startsWith('https://api.github.com/'));
      const targetUrl = useApiUrl ? asset.url! : asset.browser_download_url;
      if (!targetUrl) return null;
      const ymlHeaders: Record<string, string> = {
        'User-Agent': `ZiNC-Desktop/${currentVersion}`,
      };
      if (useApiUrl && storedToken) {
        ymlHeaders.Accept = 'application/octet-stream';
        ymlHeaders.Authorization = `Bearer ${storedToken}`;
      }
      const ymlRes = await fetch(targetUrl, { headers: ymlHeaders });
      return ymlRes.ok ? ymlRes.text() : null;
    };

    try {
      const apiHeaders: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': `ZiNC-Desktop/${currentVersion}`,
      };
      if (storedToken) {
        apiHeaders.Authorization = `Bearer ${storedToken}`;
      }
      const apiRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(repoName)}/releases/latest`,
        { headers: apiHeaders }
      );
      if (apiRes.ok) {
        const relJson = (await apiRes.json()) as {
          tag_name?: string;
          assets?: GithubReleaseAsset[];
        };
        releaseAssets = relJson.assets ?? [];

        try {
          const ymlText = await fetchReleaseYmlText(
            releaseAssets.find((a) => a.name.toLowerCase() === 'latest.yml')
          );
          if (ymlText) {
            latestYmlSha512 = extractSha512FromBuilderYml(ymlText);
          }
        } catch {}

        try {
          const linuxYmlText = await fetchReleaseYmlText(
            releaseAssets.find((a) => a.name.toLowerCase() === 'latest-linux.yml')
          );
          if (linuxYmlText) {
            latestLinuxYmlSha512 = extractSha512FromBuilderYml(linuxYmlText, payload.fileName);
          }
        } catch {}
      }
    } catch {}

    const downloadAndVerifyInstaller = async (
      urlToDownload: string,
      targetFileName: string,
      expectedHash?: { value: string; type: 'sha256' | 'sha512' },
      apiAssetUrl?: string
    ): Promise<string> => {
      const downloadsDir = app.getPath('downloads');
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
        'User-Agent': `ZiNC-Desktop/${currentVersion}`,
      };
      if (useApiDownload && storedToken) {
        downloadHeaders.Accept = 'application/octet-stream';
        downloadHeaders.Authorization = `Bearer ${storedToken}`;
      }
      const MAX_UPDATE_BYTES = 500 * 1024 * 1024; // 500 MB
      const response = await fetch(effectiveDownloadUrl, {
        headers: downloadHeaders,
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok || !response.body) {
        throw new Error(`Falha ao baixar instalador (HTTP ${response.status}).`);
      }

      const totalBytes = Number(response.headers.get('content-length') || 0);
      if (Number.isFinite(totalBytes) && totalBytes > MAX_UPDATE_BYTES) {
        throw new Error('O arquivo de atualização ultrapassa o limite máximo permitido (500 MB).');
      }

      const reader = response.body.getReader();
      const writeStream = fs.createWriteStream(tempPath);
      const hasher = crypto.createHash(expectedHash.type === 'sha256' ? 'sha256' : 'sha512');
      let received = 0;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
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
            }
            if (totalBytes > 0) {
              const pct = Math.min(92, Math.round((received / totalBytes) * 100));
              sendStatus('downloading', `Baixando ${safeName} (${pct}%)...`, pct);
            }
          }
        }
        await new Promise<void>((resolve, reject) => {
          writeStream.end(() => resolve());
          writeStream.once('error', reject);
        });
      } catch (err) {
        writeStream.destroy();
        if (fs.existsSync(tempPath)) {
          try {
            fs.unlinkSync(tempPath);
          } catch {}
        }
        throw err;
      } finally {
        reader.releaseLock();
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
    };

    if (process.platform === 'linux') {
      try {
        const debAsset = releaseAssets.find(
          (a) => a.name.toLowerCase().endsWith('.deb') || a.name === payload.fileName
        );
        const downloadUrl = debAsset?.browser_download_url || payload.downloadUrl;
        const targetFileName = debAsset?.name || payload.fileName;

        let expectedHash: { value: string; type: 'sha256' | 'sha512' } | undefined;
        if (debAsset?.digest?.startsWith('sha256:')) {
          expectedHash = { value: debAsset.digest.replace(/^sha256:/i, ''), type: 'sha256' };
        } else if (latestLinuxYmlSha512) {
          expectedHash = { value: latestLinuxYmlSha512, type: 'sha512' };
        } else if (payload.expectedSha512) {
          expectedHash = { value: payload.expectedSha512, type: 'sha512' };
        } else if (payload.expectedSha256) {
          expectedHash = { value: payload.expectedSha256, type: 'sha256' };
        }

        const destPath = await downloadAndVerifyInstaller(
          downloadUrl,
          targetFileName,
          expectedHash,
          debAsset?.url
        );
        sendStatus('opening', 'Solicitando senha do administrador (pkexec) para instalar pacote .deb...', 97);

        const installOutcome = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
          const child = spawn('pkexec', ['dpkg', '-i', destPath], {
            stdio: ['ignore', 'pipe', 'pipe'],
          });
          let stderr = '';
          let stdout = '';
          child.stdout?.on('data', (chunk) => {
            stdout += String(chunk);
          });
          child.stderr?.on('data', (chunk) => {
            stderr += String(chunk);
          });
          child.on('error', (err) => {
            resolve({ ok: false, error: `Erro ao iniciar pkexec dpkg -i: ${err.message}` });
          });
          child.on('close', (code) => {
            if (code === 0) {
              resolve({ ok: true });
              return;
            }
            if (code === 126 || code === 127) {
              resolve({
                ok: false,
                error: 'Autenticação cancelada pelo usuário ou pkexec indisponível no sistema.',
              });
              return;
            }
            const detail = (stderr || stdout).trim().slice(0, 300);
            resolve({
              ok: false,
              error: detail
                ? `Falha no dpkg -i (código ${code}): ${detail}`
                : `A instalação do pacote .deb falhou com código ${code}.`,
            });
          });
        });

        if (!installOutcome.ok) {
          const errMsg = installOutcome.error || 'Falha ao instalar o pacote .deb no Linux.';
          sendStatus('error', errMsg);
          return {
            ok: false,
            mode: 'linux_deb' as const,
            downloadedPath: destPath,
            installedAndRelaunching: false,
            error: errMsg,
          };
        }

        sendStatus('ready', 'Pacote .deb instalado com sucesso! Reiniciando o ZiNC...', 100);
        setTimeout(() => {
          app.relaunch();
          app.exit(0);
        }, 350);

        return {
          ok: true,
          mode: 'linux_deb' as const,
          downloadedPath: destPath,
          installedAndRelaunching: true,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        sendStatus('error', message);
        return {
          ok: false,
          mode: 'linux_deb' as const,
          installedAndRelaunching: false,
          error: message,
        };
      }
    }

    if (process.platform === 'win32') {
      if (app.isPackaged) {
        try {
          autoUpdater.requestHeaders = storedToken
            ? { Authorization: `Bearer ${storedToken}` }
            : {};
          autoUpdater.autoDownload = true;
          autoUpdater.autoInstallOnAppQuit = true;
          autoUpdater.removeAllListeners('download-progress');
          autoUpdater.removeAllListeners('update-downloaded');
          autoUpdater.removeAllListeners('error');

          autoUpdater.on('download-progress', (progressObj) => {
            sendStatus(
              'downloading',
              `Baixando atualização Windows (${Math.round(progressObj.percent)}%)...`,
              Math.round(progressObj.percent)
            );
          });

          sendStatus('checking', 'Consultando atualização via electron-updater...', 5);
          const checkResult = await autoUpdater.checkForUpdates();
          const updaterVersion = checkResult?.updateInfo?.version
            ? normalizeVersion(checkResult.updateInfo.version)
            : '';

          if (updaterVersion && !isRemoteVersionNewer(updaterVersion, currentVersion)) {
            const msg = `Você já está na versão mais recente (v${currentVersion}).`;
            sendStatus('ready', msg, 100);
            return { ok: false, mode: 'windows_updater' as const, error: msg };
          }

          if (updaterVersion && isRemoteVersionNewer(updaterVersion, currentVersion)) {
            sendStatus('downloading', `Baixando pacote v${updaterVersion} do Windows...`, 25);
            await autoUpdater.downloadUpdate();
            sendStatus('ready', 'Atualização pronta! Reiniciando para instalar...', 100);
            setTimeout(() => {
              autoUpdater.quitAndInstall(false, true);
            }, 400);
            return {
              ok: true,
              mode: 'windows_updater' as const,
              installedAndRelaunching: true,
            };
          }
        } catch (updaterErr) {
          const reason = updaterErr instanceof Error ? updaterErr.message : String(updaterErr);
          sendStatus(
            'downloading',
            `electron-updater indisponível (${reason}). Iniciando download direto da Release no GitHub...`,
            15
          );
        }
      }

      // Fallback garantido no Windows: baixa ZiNC-Setup-*.exe da Release do GitHub e executa silenciosamente com /S
      try {
        let exeUrl = payload.downloadUrl;
        let exeName = payload.fileName;

        const exeAsset = releaseAssets.find(
          (a) => /^ZiNC-Setup-.*\.exe$/i.test(a.name) || a.name.toLowerCase().endsWith('.exe')
        );
        if (exeAsset?.browser_download_url) {
          exeUrl = exeAsset.browser_download_url;
          exeName = exeAsset.name;
        }

        let expectedHash: { value: string; type: 'sha256' | 'sha512' } | undefined;
        if (exeAsset?.digest?.startsWith('sha256:')) {
          expectedHash = { value: exeAsset.digest.replace(/^sha256:/i, ''), type: 'sha256' };
        } else if (latestYmlSha512) {
          expectedHash = { value: latestYmlSha512, type: 'sha512' };
        } else if (payload.expectedSha512) {
          expectedHash = { value: payload.expectedSha512, type: 'sha512' };
        } else if (payload.expectedSha256) {
          expectedHash = { value: payload.expectedSha256, type: 'sha256' };
        }

        const destPath = await downloadAndVerifyInstaller(
          exeUrl,
          exeName,
          expectedHash,
          exeAsset?.url
        );
        sendStatus('opening', 'Executando instalador silencioso (/S) no Windows...', 99);

        await new Promise<void>((resolve, reject) => {
          try {
            const child = spawn(destPath, ['/S'], {
              detached: true,
              stdio: 'ignore',
            });
            child.once('error', reject);
            child.unref();
            resolve();
          } catch (spawnErr) {
            reject(spawnErr);
          }
        });

        sendStatus('ready', 'Instalador Windows iniciado! Fechando o ZiNC para concluir a atualização...', 100);
        setTimeout(() => {
          app.quit();
        }, 400);

        return {
          ok: true,
          mode: 'windows_silent' as const,
          downloadedPath: destPath,
          installedAndRelaunching: true,
        };
      } catch (fallbackErr) {
        const message = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        sendStatus('error', `Falha ao baixar ou executar instalador Windows: ${message}`);
        return {
          ok: false,
          mode: 'windows_silent' as const,
          installedAndRelaunching: false,
          error: message,
        };
      }
    }


    const unsupportedMsg = `Atualização automática não suportada na plataforma ${process.platform}.`;
    sendStatus('error', unsupportedMsg);
    return {
      ok: false,
      mode: 'linux_deb' as const,
      installedAndRelaunching: false,
      error: unsupportedMsg,
    };
  });

  for (const channel of ALLOWED_REPO_CHANNELS) {
    ipcMain.handle(channel, async (event, payload: unknown) => {
      assertAuthorizedSender(event);
      const db = getDbManager();
      switch (channel) {
        case 'zinc:db:init':
          db.init();
          return true;
        case 'zinc:db:schemaVersion':
          return db.getSchemaVersion();
        case 'zinc:db:create': {
          const parsed = RepoCreatePayloadSchema.parse(payload);
          return db.create(parsed.table, {
            numero: parsed.input.numero,
            prefixoNumero: parsed.input.prefixoNumero,
            criado_por: parsed.input.criado_por,
            demonstracao: parsed.input.demonstracao,
            dados: parsed.input.dados,
          });
        }
        case 'zinc:db:getById': {
          const parsed = RepoGetByIdPayloadSchema.parse(payload);
          return db.getById(parsed.table, parsed.id, parsed.includeDeleted);
        }
        case 'zinc:db:list': {
          const parsed = RepoListPayloadSchema.parse(payload);
          return db.list(parsed.table, parsed.options);
        }
        case 'zinc:db:update': {
          const parsed = RepoUpdatePayloadSchema.parse(payload);
          return db.update(parsed.table, parsed.id, parsed.dadosPatch, parsed.actor);
        }
        case 'zinc:db:softDelete': {
          const parsed = RepoSoftDeletePayloadSchema.parse(payload);
          return db.softDelete(parsed.table, parsed.id, parsed.actor);
        }
        case 'zinc:db:hardDeleteForTest': {
          const parsed = HardDeletePayloadSchema.parse(payload);
          return db.hardDeleteForTest(parsed.table, parsed.id);
        }
        case 'zinc:db:nextNumber': {
          const parsed = RepoNextNumberPayloadSchema.parse(payload);
          return db.nextFriendlyNumber(parsed.prefix, parsed.year);
        }
        case 'zinc:db:clearDemo':
          return db.clearDemoRecords();
        case 'zinc:db:selfTest':
          return db.runSelfTest();
        case 'zinc:db:saveModuleState': {
          const parsed = SaveModuleStatePayloadSchema.parse(payload);
          return db.saveModuleState(parsed);
        }
        case 'zinc:db:getModuleState': {
          const parsed = ModuleStorageKeyPayloadSchema.parse(payload);
          return db.getModuleState(parsed.storageKey);
        }
        case 'zinc:db:listModuleStates':
          return db.listModuleStates();
        case 'zinc:db:deleteModuleState': {
          const parsed = ModuleStorageKeyPayloadSchema.parse(payload);
          return db.deleteModuleState(parsed.storageKey);
        }
        case 'zinc:db:createSafetySnapshotFile': {
          const parsed = CreateSafetySnapshotPayloadSchema.parse(payload ?? {});
          return db.createSafetySnapshotFile(parsed.label);
        }
        case 'zinc:db:restoreSafetySnapshotFile': {
          const parsed = RestoreSafetySnapshotPayloadSchema.parse(payload);
          return db.restoreSafetySnapshotFile(parsed.filePath);
        }
        case 'zinc:db:recordMigrationAudit': {
          const parsed = RecordMigrationAuditPayloadSchema.parse(payload);
          db.recordMigrationAudit(parsed);
          return true;
        }
        default:
          throw new Error(`Canal não suportado: ${channel}`);
      }
    });
  }
}

app.whenReady().then(() => {
  applySecurityPolicies();
  getDbManager().init();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  dbManager?.close();
  dbManager = null;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

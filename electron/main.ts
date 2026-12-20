/**
 * Processo principal do Electron — ZiNC Decor & Festas (Prompts 1 e 22).
 * Segurança: contextIsolation=true, nodeIntegration=false, sandbox=true,
 * sem menu padrão, bloqueio de segunda instância, CSP restritiva,
 * bloqueio de navegação externa, DevTools desativado em produção e SQLite parametrizado.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow, ipcMain, Menu, session, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { z } from 'zod';
import {
  ALLOWED_REPO_CHANNELS,
  WindowActionSchema,
  UpdateCheckPayloadSchema,
  UpdateInstallPayloadSchema,
  RepoCreatePayloadSchema,
  RepoGetByIdPayloadSchema,
  RepoListPayloadSchema,
  RepoNextNumberPayloadSchema,
  RepoSoftDeletePayloadSchema,
  RepoUpdatePayloadSchema,
} from './ipcSchemas';
import { SqliteDatabaseManager } from './sqliteBridge';
import { buildInitialSqliteDdl, ZINC_TABLES } from '../src/data/schema';
import { isRemoteVersionNewer, normalizeVersion } from '../src/shared/utils/semver';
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
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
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
    for (const file of fs.readdirSync(logsDir)) {
      if (!file.startsWith('zinc-errors-') || !file.endsWith('.log')) continue;
      const fullPath = path.join(logsDir, file);
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs < cutoff) {
        fs.unlinkSync(fullPath);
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

function resolveTargetWindow(sender?: Electron.WebContents): BrowserWindow | null {
  const fromSender = sender ? BrowserWindow.fromWebContents(sender) : null;
  const win = fromSender ?? mainWindow;
  if (!win || win.isDestroyed()) return null;
  return win;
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

  ipcMain.handle('zinc:app:info', () => ({
    version: getInstalledDesktopVersion(),
    platform: process.platform,
    userDataPath: app.getPath('userData'),
    dbPath: getDbFilePath(),
    schemaVersion: ZINC_SCHEMA_VERSION,
    tables: ZINC_TABLES.length,
    ddlReady: buildInitialSqliteDdl().length > 0,
  }));

  ipcMain.handle('zinc:update:check', async (_event, rawPayload: unknown) => {
    const payload = UpdateCheckPayloadSchema.parse(rawPayload);
    const currentVersion = getInstalledDesktopVersion();
    try {
      const response = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(payload.owner)}/${encodeURIComponent(payload.repo)}/releases/latest`,
        {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': `ZiNC-Desktop/${currentVersion}`,
          },
        }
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
      const raw = (await response.json()) as { tag_name?: string };
      const remoteVersion = normalizeVersion(raw.tag_name ?? '');
      if (isRemoteVersionNewer(remoteVersion, currentVersion)) {
        return {
          status: 'update_available' as const,
          currentVersion,
          remoteVersion,
          message: `Nova versão v${remoteVersion} disponível!`,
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

  ipcMain.handle('zinc:update:install', async (_event, rawPayload: unknown) => {
    const payload = UpdateInstallPayloadSchema.parse(rawPayload);
    const currentVersion = getInstalledDesktopVersion();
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

    const downloadAssetToDownloads = async (urlToDownload = payload.downloadUrl, targetFileName = payload.fileName): Promise<string> => {
      const downloadsDir = app.getPath('downloads');
      if (!fs.existsSync(downloadsDir)) {
        fs.mkdirSync(downloadsDir, { recursive: true });
      }
      const safeName = path.basename(targetFileName);
      const destPath = path.join(downloadsDir, safeName);

      sendStatus('downloading', `Baixando ${safeName} do GitHub Releases...`, 10);
      const response = await fetch(urlToDownload, {
        headers: { 'User-Agent': `ZiNC-Desktop/${currentVersion}` },
      });
      if (!response.ok || !response.body) {
        throw new Error(`Falha ao baixar instalador (HTTP ${response.status}).`);
      }

      const totalBytes = Number(response.headers.get('content-length') || 0);
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          if (totalBytes > 0) {
            const pct = Math.min(95, Math.round((received / totalBytes) * 100));
            sendStatus('downloading', `Baixando ${safeName} (${pct}%)...`, pct);
          }
        }
      }

      const buffer = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      if (buffer.byteLength === 0) {
        throw new Error('O arquivo baixado está vazio. Tente novamente.');
      }
      fs.writeFileSync(destPath, buffer);
      sendStatus('downloading', `Instalador salvo em ${destPath}`, 96);
      return destPath;
    };

    if (process.platform === 'linux') {
      try {
        const destPath = await downloadAssetToDownloads();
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

        try {
          const apiRes = await fetch(
            'https://api.github.com/repos/erasmojunioradm-coder/Zinc-Loca-es-/releases/latest',
            {
              headers: {
                Accept: 'application/vnd.github+json',
                'User-Agent': `ZiNC-Desktop/${currentVersion}`,
              },
            }
          );
          if (apiRes.ok) {
            const relJson = (await apiRes.json()) as {
              tag_name?: string;
              assets?: Array<{ name: string; browser_download_url: string }>;
            };
            const relVer = normalizeVersion(relJson.tag_name ?? '');
            if (relVer && !isRemoteVersionNewer(relVer, currentVersion)) {
              const msg = `Você já está na versão mais recente (v${currentVersion}).`;
              sendStatus('ready', msg, 100);
              return { ok: false, mode: 'windows_silent' as const, error: msg };
            }
            const exeAsset = relJson.assets?.find(
              (a) => /^ZiNC-Setup-.*\.exe$/i.test(a.name) || a.name.toLowerCase().endsWith('.exe')
            );
            if (exeAsset?.browser_download_url) {
              exeUrl = exeAsset.browser_download_url;
              exeName = exeAsset.name;
            }
          }
        } catch {
          // Mantém downloadUrl validada recebida no payload se a API falhar
        }

        const destPath = await downloadAssetToDownloads(exeUrl, exeName);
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
    ipcMain.handle(channel, (_event, payload: unknown) => {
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

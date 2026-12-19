/**
 * Processo principal do Electron — ZiNC Decor & Festas (Prompt 1).
 * Segurança: contextIsolation=true, nodeIntegration=false, sandbox=true,
 * sem menu padrão, bloqueio de segunda instância, CSP restritiva,
 * bloqueio de navegação externa e DevTools desativado em produção.
 */
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow, ipcMain, Menu, session, shell } from 'electron';
import {
  ALLOWED_REPO_CHANNELS,
  WindowActionSchema,
  RepoCreatePayloadSchema,
  RepoGetByIdPayloadSchema,
  RepoListPayloadSchema,
  RepoNextNumberPayloadSchema,
  RepoSoftDeletePayloadSchema,
  RepoUpdatePayloadSchema,
} from './ipcSchemas';
import { buildInitialSqliteDdl, ZINC_TABLES } from '../src/data/schema';
import { ZINC_SCHEMA_VERSION, ZINC_VERSION } from '../src/version';

const isDev = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;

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

function applySecurityPolicies(): void {
  // CSP restritiva (permite apenas origem local e Google Fonts quando online)
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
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

  // Nega permissões desnecessárias por padrão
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

    // Rotação: remove arquivos com mais de 30 dias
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
    title: `ZiNC Decor & Festas v${ZINC_VERSION}`,
    frame: false,
    show: false,
    minWidth: 1280,
    minHeight: 720,
    backgroundColor: '#0B0820',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: isDev,
    },
  });

  // Captura queda inesperada do processo de tela
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    reportMainError(
      'Electron (render-process-gone)',
      new Error(`A janela fechou ou travou inesperadamente (${details.reason}).`)
    );
  });

  // Bloqueia navegação externa e abertura de popups não autorizados
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://wa.me/')) {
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

function registerIpcHandlers(): void {
  ipcMain.handle('zinc:window:action', (_event, rawAction: unknown) => {
    const action = WindowActionSchema.parse(rawAction);
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    }
    if (action === 'close') mainWindow.close();
  });

  ipcMain.handle('zinc:app:info', () => ({
    version: ZINC_VERSION,
    platform: process.platform,
    userDataPath: app.getPath('userData'),
    dbPath: getDbFilePath(),
    schemaVersion: ZINC_SCHEMA_VERSION,
    tables: ZINC_TABLES.length,
    ddlReady: buildInitialSqliteDdl().length > 0,
  }));

  // Lista fechada de canais do repositório SQLite (conecta better-sqlite3 no Prompt 22)
  for (const channel of ALLOWED_REPO_CHANNELS) {
    ipcMain.handle(channel, (_event, payload: unknown) => {
      switch (channel) {
        case 'zinc:db:create':
          RepoCreatePayloadSchema.parse(payload);
          break;
        case 'zinc:db:getById':
          RepoGetByIdPayloadSchema.parse(payload);
          break;
        case 'zinc:db:list':
          RepoListPayloadSchema.parse(payload);
          break;
        case 'zinc:db:update':
          RepoUpdatePayloadSchema.parse(payload);
          break;
        case 'zinc:db:softDelete':
          RepoSoftDeletePayloadSchema.parse(payload);
          break;
        case 'zinc:db:nextNumber':
          RepoNextNumberPayloadSchema.parse(payload);
          break;
        default:
          break;
      }
      throw new Error(
        `Canal ${channel} validado com sucesso. Driver nativo SQLite (better-sqlite3) será empacotado na etapa Desktop (Prompt 22).`
      );
    });
  }
}

app.whenReady().then(() => {
  applySecurityPolicies();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

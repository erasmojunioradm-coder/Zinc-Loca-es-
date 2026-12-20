/**
 * Processo principal do Electron — ZiNC Decor & Festas (Prompts 1 e 22).
 * Segurança: contextIsolation=true, nodeIntegration=false, sandbox=true,
 * sem menu padrão, bloqueio de segunda instância, CSP restritiva,
 * bloqueio de navegação externa, DevTools desativado em produção e SQLite parametrizado.
 */
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow, ipcMain, Menu, session, shell } from 'electron';
import { z } from 'zod';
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
import { SqliteDatabaseManager } from './sqliteBridge';
import { buildInitialSqliteDdl, ZINC_TABLES } from '../src/data/schema';
import { ZINC_SCHEMA_VERSION, ZINC_VERSION } from '../src/version';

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
    title: `ZiNC Decor & Festas v${ZINC_VERSION}`,
    icon: resolveWindowIcon(),
    frame: false,
    minimizable: true,
    maximizable: true,
    closable: true,
    show: false,
    minWidth: 1280,
    minHeight: 720,
    backgroundColor: '#0B0820',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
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
    version: ZINC_VERSION,
    platform: process.platform,
    userDataPath: app.getPath('userData'),
    dbPath: getDbFilePath(),
    schemaVersion: ZINC_SCHEMA_VERSION,
    tables: ZINC_TABLES.length,
    ddlReady: buildInitialSqliteDdl().length > 0,
  }));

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

import { contextBridge, ipcRenderer } from 'electron';
import { ALLOWED_REPO_CHANNELS } from './ipcSchemas';

const allowedSet = new Set<string>(ALLOWED_REPO_CHANNELS);

/**
 * Preload mínimo e seguro: expõe apenas os canais explicitamente autorizados.
 */
contextBridge.exposeInMainWorld('zincDesktop', {
  isDesktop: true,
  minimizeWindow: () => ipcRenderer.send('zinc:window:minimize'),
  maximizeWindow: () => ipcRenderer.send('zinc:window:maximize'),
  toggleMaximize: () => ipcRenderer.send('zinc:window:maximize'),
  closeWindow: () => ipcRenderer.send('zinc:window:close'),
  windowAction: (action: 'minimize' | 'maximize' | 'close') =>
    ipcRenderer.invoke('zinc:window:action', action),
  getAppInfo: () => ipcRenderer.invoke('zinc:app:info'),
  checkDesktopUpdate: (payload: { owner: string; repo: string; useStoredToken?: boolean }) =>
    ipcRenderer.invoke('zinc:update:check', payload),
  installDesktopUpdate: (payload: {
    owner?: string;
    repo?: string;
    downloadUrl: string;
    fileName: string;
    version: string;
    expectedSha256?: string;
    expectedSha512?: string;
    useStoredToken?: boolean;
  }) => ipcRenderer.invoke('zinc:update:install', payload),
  onUpdateProgress: (
    handler: (progress: { stage: string; percent?: number; message: string }) => void
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { stage: string; percent?: number; message: string }
    ) => handler(payload);
    ipcRenderer.on('zinc:update:status', listener);
    return () => ipcRenderer.removeListener('zinc:update:status', listener);
  },
  setSecretToken: (payload: { key: 'github_update_token'; value: string }) =>
    ipcRenderer.invoke('zinc:secrets:set', payload),
  getSecretTokenStatus: (payload: { key: 'github_update_token' }) =>
    ipcRenderer.invoke('zinc:secrets:status', payload),
  deleteSecretToken: (payload: { key: 'github_update_token' }) =>
    ipcRenderer.invoke('zinc:secrets:delete', payload),
  repoInvoke: (channel: string, payload: unknown) => {
    if (!allowedSet.has(channel)) {
      return Promise.reject(new Error(`Canal IPC não autorizado: ${channel}`));
    }
    return ipcRenderer.invoke(channel, payload);
  },
  saveBackupToExtraFolder: (payload: { targetDirectory: string; fileName: string; zipBase64: string }) =>
    ipcRenderer.invoke('zinc:backup:saveExtraFolder', payload),
  selectBackupFolder: () => ipcRenderer.invoke('zinc:backup:selectFolder'),
  readBackupFile: (payload: { filePath: string }) =>
    ipcRenderer.invoke('zinc:backup:readFile', payload),
  saveSignedContractAttachment: (payload: {
    storageKey: string;
    fileName: string;
    mimeType: string;
    contentBase64: string;
  }) => ipcRenderer.invoke('zinc:contract:saveAttachment', payload),
  readSignedContractAttachment: (payload: { storageKey: string }) =>
    ipcRenderer.invoke('zinc:contract:readAttachment', payload),
  listSignedContractAttachments: () => ipcRenderer.invoke('zinc:contract:listAttachments'),
  openSignedContractAttachment: (payload: { storageKey: string }) =>
    ipcRenderer.invoke('zinc:contract:openAttachment', payload),
  getWhatsAppStatus: () => ipcRenderer.invoke('zinc:whatsapp:status'),
  sendWhatsAppMessage: (payload: {
    phone: string;
    message: string;
    templateName?: string;
    languageCode?: string;
    templateParams?: string[];
  }) => ipcRenderer.invoke('zinc:whatsapp:send', payload),
  onMainProcessError: (
    handler: (payload: { source: string; message: string; stack?: string }) => void
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { source: string; message: string; stack?: string }
    ) => handler(payload);
    ipcRenderer.on('zinc:error:main', listener);
    return () => ipcRenderer.removeListener('zinc:error:main', listener);
  },
});


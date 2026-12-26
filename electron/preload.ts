import { contextBridge, ipcRenderer } from 'electron';
import { ALLOWED_REPO_CHANNELS } from './ipcSchemas';

const allowedSet = new Set<string>(ALLOWED_REPO_CHANNELS);

/**
 * Preload mínimo e seguro: expõe apenas os canais explicitamente autorizados.
 */
contextBridge.exposeInMainWorld('ldDesktop', {
  isDesktop: true,
  minimizeWindow: () => ipcRenderer.send('ld:window:minimize'),
  maximizeWindow: () => ipcRenderer.send('ld:window:maximize'),
  toggleMaximize: () => ipcRenderer.send('ld:window:maximize'),
  closeWindow: () => ipcRenderer.send('ld:window:close'),
  windowAction: (action: 'minimize' | 'maximize' | 'close') =>
    ipcRenderer.invoke('ld:window:action', action),
  getAppInfo: () => ipcRenderer.invoke('ld:app:info'),
  checkDesktopUpdate: (payload: { owner: string; repo: string; useStoredToken?: boolean }) =>
    ipcRenderer.invoke('ld:update:check', payload),
  installDesktopUpdate: (payload: {
    owner?: string;
    repo?: string;
    downloadUrl: string;
    fileName: string;
    version: string;
    expectedSha256?: string;
    expectedSha512?: string;
    useStoredToken?: boolean;
  }) => ipcRenderer.invoke('ld:update:install', payload),
  onUpdateProgress: (
    handler: (progress: { stage: string; percent?: number; message: string }) => void
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { stage: string; percent?: number; message: string }
    ) => handler(payload);
    ipcRenderer.on('ld:update:status', listener);
    return () => ipcRenderer.removeListener('ld:update:status', listener);
  },
  setSecretToken: (payload: { key: 'github_update_token'; value: string }) =>
    ipcRenderer.invoke('ld:secrets:set', payload),
  getSecretTokenStatus: (payload: { key: 'github_update_token' }) =>
    ipcRenderer.invoke('ld:secrets:status', payload),
  deleteSecretToken: (payload: { key: 'github_update_token' }) =>
    ipcRenderer.invoke('ld:secrets:delete', payload),
  repoInvoke: (channel: string, payload: unknown) => {
    if (!allowedSet.has(channel)) {
      return Promise.reject(new Error(`Canal IPC não autorizado: ${channel}`));
    }
    return ipcRenderer.invoke(channel, payload);
  },
  saveBackupToExtraFolder: (payload: { targetDirectory: string; fileName: string; zipBase64: string }) =>
    ipcRenderer.invoke('ld:backup:saveExtraFolder', payload),
  selectBackupFolder: () => ipcRenderer.invoke('ld:backup:selectFolder'),
  readBackupFile: (payload: { filePath: string }) =>
    ipcRenderer.invoke('ld:backup:readFile', payload),
  saveSignedContractAttachment: (payload: {
    storageKey: string;
    fileName: string;
    mimeType: string;
    contentBase64: string;
  }) => ipcRenderer.invoke('ld:contract:saveAttachment', payload),
  readSignedContractAttachment: (payload: { storageKey: string }) =>
    ipcRenderer.invoke('ld:contract:readAttachment', payload),
  listSignedContractAttachments: () => ipcRenderer.invoke('ld:contract:listAttachments'),
  openSignedContractAttachment: (payload: { storageKey: string }) =>
    ipcRenderer.invoke('ld:contract:openAttachment', payload),
  getWhatsAppStatus: () => ipcRenderer.invoke('ld:whatsapp:status'),
  sendWhatsAppMessage: (payload: {
    phone: string;
    message: string;
    templateName?: string;
    languageCode?: string;
    templateParams?: string[];
  }) => ipcRenderer.invoke('ld:whatsapp:send', payload),
  onMainProcessError: (
    handler: (payload: { source: string; message: string; stack?: string }) => void
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { source: string; message: string; stack?: string }
    ) => handler(payload);
    ipcRenderer.on('ld:error:main', listener);
    return () => ipcRenderer.removeListener('ld:error:main', listener);
  },
});


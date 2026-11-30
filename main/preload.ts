import { contextBridge, ipcRenderer } from 'electron';
import type {
  BackupSummary,
  ClipboardItem,
  ExportFormat,
  ExportResult,
  OcrResult,
  SnippetSaveInput,
  ToastMessage,
  UpdateState,
  VeltAPI,
  VeltAppState,
  VeltSettings,
} from '../shared/types';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

function subscribeVoid(channel: string, cb: () => void): () => void {
  const listener = () => cb();
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api: VeltAPI = {
  getHistory: (query?: string) => ipcRenderer.invoke('clipboard:get-history', query),
  getItemDetail: (id: string) => ipcRenderer.invoke('clipboard:get-item-detail', id),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial: Partial<VeltSettings>) => ipcRenderer.invoke('settings:update', partial),
  getAppState: () => ipcRenderer.invoke('app:get-state'),
  copyItem: (id: string) => ipcRenderer.invoke('clipboard:copy-item', id),
  pasteItem: (id: string) => ipcRenderer.invoke('clipboard:paste-item', id),
  pastePlainText: (id: string) => ipcRenderer.invoke('clipboard:paste-plain', id),
  copyOnlyAndHide: (id: string) => ipcRenderer.invoke('clipboard:copy-and-hide', id),
  copyRawText: (text: string, recordInHistory = false) =>
    ipcRenderer.invoke('clipboard:copy-raw', text, recordInHistory),
  togglePin: (id: string) => ipcRenderer.invoke('clipboard:toggle-pin', id),
  assignCollection: (id: string, collectionId: string | null) =>
    ipcRenderer.invoke('collection:assign', id, collectionId),
  createCollection: (name: string, color?: string) =>
    ipcRenderer.invoke('collection:create', name, color),
  updateItemText: (id: string, text: string) =>
    ipcRenderer.invoke('clipboard:update-text', id, text),
  saveSnippet: (input: SnippetSaveInput) => ipcRenderer.invoke('clipboard:save-snippet', input),
  mergeItems: (ids: string[], separator: string) =>
    ipcRenderer.invoke('clipboard:merge-items', ids, separator),
  saveImageAsPng: (id: string) => ipcRenderer.invoke('clipboard:save-image-as', id),
  exportItem: (id: string, format: ExportFormat) =>
    ipcRenderer.invoke('clipboard:export-item', id, format),
  startDrag: (id: string) => ipcRenderer.send('clipboard:start-drag', id),
  addToPasteQueue: (ids: string[]) => ipcRenderer.invoke('queue:add', ids),
  removeFromPasteQueue: (id: string) => ipcRenderer.invoke('queue:remove', id),
  clearPasteQueue: () => ipcRenderer.invoke('queue:clear'),
  toggleQueueMode: () => ipcRenderer.invoke('queue:toggle-mode'),
  triggerScreenOcr: () => ipcRenderer.invoke('ocr:trigger-screen'),
  triggerColorPicker: () => ipcRenderer.invoke('color-picker:trigger'),
  runImageOcr: (id: string, preprocessedPngBytes: Uint8Array) =>
    ipcRenderer.invoke('ocr:run-image', id, preprocessedPngBytes),
  scanImageQr: (id: string) => ipcRenderer.invoke('qr:scan-image', id),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  softDeleteItem: (id: string) => ipcRenderer.invoke('clipboard:soft-delete', id),
  restoreDeletedItem: (id: string) => ipcRenderer.invoke('clipboard:restore-delete', id),
  commitDeleteItem: (id: string) => ipcRenderer.invoke('clipboard:commit-delete', id),
  clearUnpinned: () => ipcRenderer.invoke('clipboard:clear-unpinned'),
  hideWindow: () => ipcRenderer.invoke('window:hide'),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleWindowPinned: () => ipcRenderer.invoke('window:toggle-pin'),
  toggleFloatingButton: () => ipcRenderer.invoke('floating:toggle'),
  togglePaused: () => ipcRenderer.invoke('clipboard:toggle-paused'),
  openExternalUrl: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  revealInExplorer: (targetPath: string) => ipcRenderer.invoke('shell:reveal-path', targetPath),
  getAssetUrl: (assetFile: string) => `velt-asset://local/${encodeURIComponent(assetFile)}`,
  getAssetThumbUrl: (assetFile: string) =>
    `velt-asset://local/${encodeURIComponent(assetFile)}?thumb=1`,
  getUpdateState: () => ipcRenderer.invoke('updater:get-state'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  quitAndInstallUpdate: () => ipcRenderer.invoke('updater:install'),
  onHistoryUpdated: (cb: (items: ClipboardItem[]) => void) => subscribe('velt:history-updated', cb),
  onAppStateChanged: (cb: (state: VeltAppState) => void) => subscribe('velt:state-changed', cb),
  onSettingsUpdated: (cb: (settings: VeltSettings) => void) => subscribe('velt:settings-updated', cb),
  onOpenSettings: (cb: () => void) => subscribeVoid('velt:open-settings', cb),
  onOpenShortcuts: (cb: () => void) => subscribeVoid('velt:open-shortcuts', cb),
  onToast: (cb: (toast: ToastMessage) => void) => subscribe('velt:toast', cb),
  onWindowShown: (cb: () => void) => subscribeVoid('velt:window-shown', cb),
  onWindowHidden: (cb: () => void) => subscribeVoid('velt:window-hidden', cb),
  onUpdateStatus: (cb: (state: UpdateState) => void) => subscribe('velt:update-status', cb),
};

export type { BackupSummary, ExportResult, OcrResult, UpdateState };

contextBridge.exposeInMainWorld('velt', api);

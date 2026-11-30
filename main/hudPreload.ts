import { contextBridge, ipcRenderer } from 'electron';

export interface HudPayload {
  message: string;
  tone: 'info' | 'success' | 'warning';
}

contextBridge.exposeInMainWorld('veltHud', {
  onMessage: (cb: (payload: HudPayload) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: HudPayload) => cb(payload);
    ipcRenderer.on('hud:message', listener);
    return () => ipcRenderer.removeListener('hud:message', listener);
  },
});

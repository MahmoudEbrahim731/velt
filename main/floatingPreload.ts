import { contextBridge, ipcRenderer } from 'electron';

const iconDataUrl: string = ipcRenderer.sendSync('floating:get-icon-sync');

contextBridge.exposeInMainWorld('veltFloating', {
  iconDataUrl,
  moveBy: (dx: number, dy: number) => ipcRenderer.send('floating:move-by', dx, dy),
  commitPosition: () => ipcRenderer.send('floating:commit-position'),
  toggleMain: () => ipcRenderer.send('floating:toggle-main'),
  showContextMenu: () => ipcRenderer.send('floating:show-context-menu'),
  onPausedChange: (cb: (paused: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, paused: boolean) => cb(paused);
    ipcRenderer.on('floating:paused-changed', listener);
    return () => ipcRenderer.removeListener('floating:paused-changed', listener);
  },
});

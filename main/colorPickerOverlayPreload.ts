import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('veltColorPicker', {
  onCaptureReady: (cb: (dataUrl: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, dataUrl: string) => cb(dataUrl);
    ipcRenderer.on('color-picker:capture-data', listener);
    return () => ipcRenderer.removeListener('color-picker:capture-data', listener);
  },
  submitColor: (hex: string) => ipcRenderer.send('color-picker:submit', hex),
  cancel: () => ipcRenderer.send('color-picker:cancel'),
});

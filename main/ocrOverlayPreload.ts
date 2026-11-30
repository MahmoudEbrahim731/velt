import { contextBridge, ipcRenderer } from 'electron';

export interface OcrCropSubmission {
  ocrPngBytes: Uint8Array;
  rawPngBytes: Uint8Array;
}

contextBridge.exposeInMainWorld('veltOcrOverlay', {
  onCaptureReady: (cb: (dataUrl: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, dataUrl: string) => cb(dataUrl);
    ipcRenderer.on('ocr:capture-data', listener);
    return () => ipcRenderer.removeListener('ocr:capture-data', listener);
  },
  submitCrop: (payload: OcrCropSubmission) => ipcRenderer.send('ocr:submit-crop', payload),
  cancel: () => ipcRenderer.send('ocr:cancel'),
});

import { BrowserWindow, desktopCapturer, ipcMain, screen } from 'electron';
import path from 'node:path';

export interface ColorPickerControllerOptions {
  preloadPath: string;
  onColorPicked: (hex: string) => void;
  onCancelled: () => void;
}

export class ColorPickerOverlayController {
  private win: BrowserWindow | null = null;
  private options: ColorPickerControllerOptions;
  private ipcRegistered = false;

  constructor(options: ColorPickerControllerOptions) {
    this.options = options;
    this.registerIpc();
  }

  private registerIpc(): void {
    if (this.ipcRegistered) return;
    this.ipcRegistered = true;

    ipcMain.on('color-picker:submit', (_event, hex: string) => {
      this.close();
      if (typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex.trim())) {
        this.options.onColorPicked(hex.trim().toUpperCase());
      } else {
        this.options.onCancelled();
      }
    });

    ipcMain.on('color-picker:cancel', () => {
      this.close();
      this.options.onCancelled();
    });
  }

  isActive(): boolean {
    return Boolean(this.win && !this.win.isDestroyed());
  }

  async openOnActiveMonitor(): Promise<boolean> {
    if (this.win && !this.win.isDestroyed()) {
      this.win.focus();
      return true;
    }

    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const allDisplays = screen.getAllDisplays();
    const displayIdx = allDisplays.findIndex((d) => d.id === display.id);

    const physWidth = Math.max(1, Math.round(display.bounds.width * display.scaleFactor));
    const physHeight = Math.max(1, Math.round(display.bounds.height * display.scaleFactor));

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: physWidth, height: physHeight },
    });

    const matchedSource =
      sources.find((s) => s.display_id === String(display.id)) ??
      sources[Math.max(0, displayIdx)] ??
      sources[0];

    if (!matchedSource || matchedSource.thumbnail.isEmpty()) {
      return false;
    }

    const dataUrl = matchedSource.thumbnail.toDataURL();

    this.win = new BrowserWindow({
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      fullscreenable: false,
      enableLargerThanScreen: true,
      hasShadow: false,
      show: false,
      webPreferences: {
        preload: this.options.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.win.setBounds(display.bounds);
    this.win.setAlwaysOnTop(true, 'screen-saver');

    const htmlPath = path.join(__dirname, 'colorPickerOverlay.html');
    void this.win.loadFile(htmlPath);

    this.win.webContents.once('did-finish-load', () => {
      if (!this.win || this.win.isDestroyed()) return;
      this.win.setBounds(display.bounds);
      this.win.webContents.send('color-picker:capture-data', dataUrl);
      this.win.show();
      this.win.focus();
    });

    this.win.on('closed', () => {
      this.win = null;
    });

    return true;
  }

  close(): void {
    if (this.win && !this.win.isDestroyed()) {
      this.win.destroy();
    }
    this.win = null;
  }
}

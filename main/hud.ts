import { BrowserWindow, screen } from 'electron';
import path from 'node:path';

export type HudTone = 'info' | 'success' | 'warning';

const HUD_WIDTH = 300;
const HUD_HEIGHT = 46;
const HUD_DURATION_MS = 1500;
const HUD_IDLE_DESTROY_MS = 15_000;

export class MiniHudController {
  private win: BrowserWindow | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private idleDestroyTimer: ReturnType<typeof setTimeout> | null = null;
  private preloadPath: string;
  private ready = false;
  private pendingMessage: { message: string; tone: HudTone } | null = null;

  constructor(preloadPath: string) {
    this.preloadPath = preloadPath;
  }

  show(message: string, tone: HudTone = 'info'): void {
    if (this.idleDestroyTimer) {
      clearTimeout(this.idleDestroyTimer);
      this.idleDestroyTimer = null;
    }
    this.ensureWindow();
    if (!this.win || this.win.isDestroyed()) return;

    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const wa = display.workArea;
    const x = Math.round(wa.x + (wa.width - HUD_WIDTH) / 2);
    const y = Math.round(wa.y + wa.height - HUD_HEIGHT - 24);
    this.win.setPosition(x, y, false);

    if (this.ready) {
      this.win.webContents.send('hud:message', { message, tone });
      this.win.showInactive();
    } else {
      this.pendingMessage = { message, tone };
    }

    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => {
      if (this.win && !this.win.isDestroyed()) {
        this.win.hide();
      }
      this.idleDestroyTimer = setTimeout(() => {
        this.idleDestroyTimer = null;
        this.destroy();
      }, HUD_IDLE_DESTROY_MS);
    }, HUD_DURATION_MS);
  }

  destroy(): void {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.idleDestroyTimer) {
      clearTimeout(this.idleDestroyTimer);
      this.idleDestroyTimer = null;
    }
    if (this.win && !this.win.isDestroyed()) {
      this.win.destroy();
    }
    this.win = null;
    this.ready = false;
  }

  private ensureWindow(): void {
    if (this.win && !this.win.isDestroyed()) return;

    this.ready = false;
    this.win = new BrowserWindow({
      width: HUD_WIDTH,
      height: HUD_HEIGHT,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      focusable: false,
      hasShadow: false,
      show: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.win.setIgnoreMouseEvents(true);
    this.win.setAlwaysOnTop(true, 'floating');
    this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    const htmlPath = path.join(__dirname, 'hud.html');
    void this.win.loadFile(htmlPath);

    this.win.webContents.once('did-finish-load', () => {
      this.ready = true;
      if (this.pendingMessage && this.win && !this.win.isDestroyed()) {
        this.win.webContents.send('hud:message', this.pendingMessage);
        this.pendingMessage = null;
        this.win.showInactive();
      }
    });

    this.win.on('closed', () => {
      this.win = null;
      this.ready = false;
    });
  }
}

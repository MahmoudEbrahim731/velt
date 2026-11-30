import { BrowserWindow, Menu, ipcMain, screen } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { FloatingAction, FloatingPosition } from '../shared/types';

const BUTTON_SIZE = 44;
const EDGE_INSET = 4;

export interface FloatingWindowControllerOptions {
  iconPath: string;
  preloadPath: string;
  getInitialPosition: () => FloatingPosition | null;
  onSavePosition: (pos: FloatingPosition) => void;
  isPaused: () => boolean;
  onAction: (action: FloatingAction) => void;
}

export class FloatingButtonController {
  private win: BrowserWindow | null = null;
  private options: FloatingWindowControllerOptions;
  private ipcRegistered = false;
  private snapTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: FloatingWindowControllerOptions) {
    this.options = options;
    this.registerIpc();
  }

  private cancelSnapAnimation(): void {
    if (this.snapTimer) {
      clearInterval(this.snapTimer);
      this.snapTimer = null;
    }
  }

  private registerIpc(): void {
    if (this.ipcRegistered) return;
    this.ipcRegistered = true;

    ipcMain.on('floating:move-by', (_event, dx: number, dy: number) => {
      if (!this.win || this.win.isDestroyed()) return;
      this.cancelSnapAnimation();
      const [x, y] = this.win.getPosition();
      const clamped = this.clampToNearestWorkArea(x + Math.round(dx), y + Math.round(dy));
      this.win.setPosition(clamped.x, clamped.y, false);
    });

    ipcMain.on('floating:commit-position', () => {
      if (!this.win || this.win.isDestroyed()) return;
      const [curX, curY] = this.win.getPosition();
      const snapped = this.computeMagneticEdgeSnap(curX, curY);
      this.animateToPosition(curX, curY, snapped.x, snapped.y, () => {
        this.options.onSavePosition(snapped);
      });
    });

    ipcMain.on('floating:toggle-main', () => {
      this.options.onAction('toggle-main');
    });

    ipcMain.on('floating:show-context-menu', () => {
      if (!this.win || this.win.isDestroyed()) return;
      const paused = this.options.isPaused();
      const menu = Menu.buildFromTemplate([
        {
          label: 'Screen OCR',
          click: () => this.options.onAction('screen-ocr'),
        },
        {
          label: 'Convert AR/EN',
          click: () => this.options.onAction('convert-ar-en'),
        },
        { type: 'separator' },
        {
          label: paused ? 'Resume Recording' : 'Pause Recording',
          click: () => this.options.onAction('toggle-pause'),
        },
        {
          label: 'Hide Button',
          click: () => this.options.onAction('hide-button'),
        },
      ]);
      menu.popup({ window: this.win });
    });

    ipcMain.on('floating:get-icon-sync', (event) => {
      try {
        const buf = fs.readFileSync(this.options.iconPath);
        event.returnValue = `data:image/png;base64,${buf.toString('base64')}`;
      } catch {
        event.returnValue = '';
      }
    });
  }

  isVisible(): boolean {
    return Boolean(this.win && !this.win.isDestroyed());
  }

  create(): void {
    if (this.win && !this.win.isDestroyed()) {
      return;
    }

    const pos = this.resolveInitialPosition();

    this.win = new BrowserWindow({
      width: BUTTON_SIZE,
      height: BUTTON_SIZE,
      x: pos.x,
      y: pos.y,
      transparent: true,
      frame: false,
      hasShadow: false,
      thickFrame: false,
      roundedCorners: false,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: false,
      alwaysOnTop: true,
      backgroundColor: '#00000000',
      show: false,
      webPreferences: {
        preload: this.options.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.win.setAlwaysOnTop(true, 'floating');
    this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    const htmlPath = path.join(__dirname, 'floating.html');
    void this.win.loadFile(htmlPath);

    this.win.once('ready-to-show', () => {
      if (!this.win || this.win.isDestroyed()) return;
      this.win.showInactive();
      this.win.webContents.send('floating:paused-changed', this.options.isPaused());
    });

    this.win.on('closed', () => {
      this.cancelSnapAnimation();
      this.win = null;
    });
  }

  destroy(): void {
    this.cancelSnapAnimation();
    if (this.win && !this.win.isDestroyed()) {
      this.win.destroy();
    }
    this.win = null;
  }

  updatePaused(paused: boolean): void {
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('floating:paused-changed', paused);
    }
  }

  private resolveInitialPosition(): FloatingPosition {
    const saved = this.options.getInitialPosition();
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      return this.computeMagneticEdgeSnap(saved.x, saved.y);
    }

    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const { x, y, width, height } = display.workArea;
    return {
      x: x + width - BUTTON_SIZE - EDGE_INSET,
      y: y + Math.round((height - BUTTON_SIZE) / 2),
    };
  }

  private clampToNearestWorkArea(targetX: number, targetY: number): FloatingPosition {
    const display = screen.getDisplayNearestPoint({
      x: targetX + Math.round(BUTTON_SIZE / 2),
      y: targetY + Math.round(BUTTON_SIZE / 2),
    });
    const wa = display.workArea;
    const minX = wa.x;
    const minY = wa.y;
    const maxX = wa.x + wa.width - BUTTON_SIZE;
    const maxY = wa.y + wa.height - BUTTON_SIZE;
    return {
      x: Math.max(minX, Math.min(maxX, targetX)),
      y: Math.max(minY, Math.min(maxY, targetY)),
    };
  }

  private computeMagneticEdgeSnap(curX: number, curY: number): FloatingPosition {
    const display = screen.getDisplayNearestPoint({
      x: curX + Math.round(BUTTON_SIZE / 2),
      y: curY + Math.round(BUTTON_SIZE / 2),
    });
    const wa = display.workArea;
    const leftEdgeX = wa.x + EDGE_INSET;
    const rightEdgeX = wa.x + wa.width - BUTTON_SIZE - EDGE_INSET;
    const snapX =
      Math.abs(curX - leftEdgeX) <= Math.abs(curX - rightEdgeX) ? leftEdgeX : rightEdgeX;

    const minY = wa.y + EDGE_INSET;
    const maxY = wa.y + wa.height - BUTTON_SIZE - EDGE_INSET;
    const snapY = Math.max(minY, Math.min(maxY, curY));

    return { x: snapX, y: snapY };
  }

  private animateToPosition(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    onDone: () => void
  ): void {
    this.cancelSnapAnimation();
    if (!this.win || this.win.isDestroyed()) return;

    if (Math.abs(fromX - toX) <= 1 && Math.abs(fromY - toY) <= 1) {
      this.win.setPosition(toX, toY, false);
      onDone();
      return;
    }

    const totalSteps = 10;
    let step = 0;

    this.snapTimer = setInterval(() => {
      if (!this.win || this.win.isDestroyed()) {
        this.cancelSnapAnimation();
        return;
      }
      step += 1;
      const t = step / totalSteps;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const nextX = Math.round(fromX + (toX - fromX) * easeOut);
      const nextY = Math.round(fromY + (toY - fromY) * easeOut);
      this.win.setPosition(nextX, nextY, false);

      if (step >= totalSteps) {
        this.cancelSnapAnimation();
        this.win.setPosition(toX, toY, false);
        onDone();
      }
    }, 14);
  }
}

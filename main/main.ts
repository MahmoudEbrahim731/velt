import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  protocol,
  screen,
  shell,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { getAvailableExportFormats } from '../shared/exportFormats';
import {
  cleanArabicText,
  convertArEnLayout,
  fixPdfLineBreaks,
  resolveSnippetPlaceholders,
  stripInvisibleChars,
} from '../shared/textIntelligence';
import type {
  BackupSummary,
  ExportFormat,
  ExportResult,
  FloatingAction,
  GlobalShortcutConfig,
  GlobalShortcutKey,
  OcrResult,
  ShortcutStatus,
  SnippetSaveInput,
  ToastMessage,
  VeltAppState,
  VeltSettings,
} from '../shared/types';
import {
  captureExternalForegroundHwnd,
  restoreForegroundWindow,
  simulateCtrlV,
} from './activeWindow';
import { ClipboardManager } from './clipboard';
import { ColorPickerOverlayController } from './colorPickerOverlay';
import { buildDefaultExportFilename, exportClipboardItem } from './exporter';
import { FloatingButtonController } from './floating';
import { MiniHudController } from './hud';
import { recognizePngBuffer, terminateOcrWorker } from './ocr';
import { OcrOverlayController } from './ocrOverlay';
import { decodeQrFromFile, decodeQrFromPngBuffer } from './qr';
import { DEFAULT_SHORTCUTS, VeltStorage } from './storage';
import { VeltUpdater } from './updater';

app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256 --expose-gc');
app.commandLine.appendSwitch('disk-cache-size', String(16 * 1024 * 1024));

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'velt-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: false,
    },
  },
]);

const DEFAULT_WIDTH = 840;
const DEFAULT_HEIGHT = 560;
const MIN_WIDTH = 720;
const MIN_HEIGHT = 480;
const UNDO_GRACE_MS = 4000;
const STARTUP_HIDDEN_ARG = '--hidden';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let nativeDialogOpen = false;
let resizeSaveTimer: ReturnType<typeof setTimeout> | null = null;
let idleTrimTimer: ReturnType<typeof setTimeout> | null = null;
let storage: VeltStorage;
let settings: VeltSettings;
let clipboardManager: ClipboardManager;
let floatingController: FloatingButtonController;
let miniHud: MiniHudController;
let ocrOverlay: OcrOverlayController;
let colorPickerOverlay: ColorPickerOverlayController;
let updater: VeltUpdater;
let shortcutStatuses: ShortcutStatus[] = [];
let lastExternalHwnd: unknown | null = null;
let pasteQueueIds: string[] = [];
let queueMode = false;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveBuildAsset(filename: string): string {
  const candidates = [
    path.resolve(app.getAppPath(), 'build', filename),
    path.resolve(__dirname, '..', '..', 'build', filename),
    path.resolve(process.resourcesPath ?? '', 'build', filename),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0];
}

function prunePasteQueue(): void {
  const validIds = new Set(clipboardManager.getItems().map((item) => item.id));
  pasteQueueIds = pasteQueueIds.filter((id) => validIds.has(id));
}

function buildAppState(): VeltAppState {
  const counts = clipboardManager.getCounts();
  return {
    paused: settings.paused,
    floatingVisible: floatingController.isVisible(),
    windowPinned: settings.windowPinned,
    shortcuts: shortcutStatuses,
    totalItems: counts.totalItems,
    unpinnedCount: counts.unpinnedCount,
    pinnedCount: counts.pinnedCount,
    pasteQueueIds,
    queueMode,
  };
}

function broadcastState(): void {
  const state = buildAppState();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('velt:state-changed', state);
  }
  refreshTrayMenu();
}

function sendToast(message: string, tone: ToastMessage['tone'] = 'info'): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('velt:toast', {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      message,
      tone,
    } satisfies ToastMessage);
  }
}

function positionWindowOnActiveMonitor(win: BrowserWindow): void {
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const wa = display.workArea;
  const bounds = win.getBounds();
  const width = bounds.width || DEFAULT_WIDTH;
  const height = bounds.height || DEFAULT_HEIGHT;

  let targetX: number;
  let targetY: number;

  if (settings.windowPositionMode === 'cursor') {
    targetX = cursor.x + 14;
    targetY = cursor.y + 14;
    if (targetX + width > wa.x + wa.width) {
      targetX = cursor.x - width - 10;
    }
    if (targetY + height > wa.y + wa.height) {
      targetY = cursor.y - height - 10;
    }
  } else {
    targetX = Math.round(wa.x + (wa.width - width) / 2);
    targetY = Math.round(wa.y + (wa.height - height) / 2);
  }

  const clampedX = Math.max(wa.x, Math.min(wa.x + wa.width - width, targetX));
  const clampedY = Math.max(wa.y, Math.min(wa.y + wa.height - height, targetY));

  win.setPosition(clampedX, clampedY, false);
}

function cancelIdleTrim(): void {
  if (idleTrimTimer) {
    clearTimeout(idleTrimTimer);
    idleTrimTimer = null;
  }
}

function scheduleIdleTrim(): void {
  cancelIdleTrim();
  idleTrimTimer = setTimeout(() => {
    idleTrimTimer = null;
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      void mainWindow.webContents.session.clearCache();
      try {
        (globalThis as { gc?: () => void }).gc?.();
      } catch {
        // ignore if --expose-gc is not set
      }
    }
  }, 10_000);
}

function showMainWindow(): void {
  const external = captureExternalForegroundHwnd();
  if (external) {
    lastExternalHwnd = external;
  }

  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow(true);
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  positionWindowOnActiveMonitor(mainWindow);
  mainWindow.show();
  mainWindow.focus();
  mainWindow.webContents.send('velt:window-shown');
}

function toggleMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    showMainWindow();
    return;
  }
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide();
  } else {
    showMainWindow();
  }
}

function setPaused(nextPaused: boolean, showHud = false): boolean {
  settings = { ...settings, paused: nextPaused };
  clipboardManager.setPaused(nextPaused);
  floatingController.updatePaused(nextPaused);
  void storage.saveSettings(settings);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('velt:settings-updated', settings);
  }
  broadcastState();
  if (showHud) {
    miniHud.show(
      nextPaused ? 'Incognito · Recording Paused' : 'Recording Active',
      nextPaused ? 'warning' : 'success'
    );
  }
  return nextPaused;
}

function setFloatingVisible(nextVisible: boolean): boolean {
  settings = { ...settings, floatingEnabled: nextVisible };
  if (nextVisible) {
    floatingController.create();
  } else {
    floatingController.destroy();
  }
  void storage.saveSettings(settings);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('velt:settings-updated', settings);
  }
  broadcastState();
  return floatingController.isVisible();
}

function convertClipboardInPlace(showHud = true): void {
  const text = clipboard.readText();
  if (!text || !text.trim()) {
    if (showHud) miniHud.show('No clipboard text to convert', 'warning');
    return;
  }
  const { converted, appliedDirection } = convertArEnLayout(text, 'auto');
  clipboardManager.copyRawText(converted, true);
  if (showHud) {
    miniHud.show(
      appliedDirection === 'en-to-ar' ? 'Converted EN → AR' : 'Converted AR → EN',
      'success'
    );
  }
}

function cleanClipboardInPlace(showHud = true): void {
  const text = clipboard.readText();
  if (!text || !text.trim()) {
    if (showHud) miniHud.show('No clipboard text to clean', 'warning');
    return;
  }
  const cleaned = cleanArabicText(fixPdfLineBreaks(text));
  clipboardManager.copyRawText(cleaned, true);
  if (showHud) {
    miniHud.show('Cleaned Clipboard Text', 'success');
  }
}

async function pasteItemToPreviousWindow(id: string): Promise<{ ok: boolean; error?: string }> {
  const res = await clipboardManager.copyItemToClipboard(id, true);
  if (!res.ok) return res;

  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.hide();
  }

  restoreForegroundWindow(lastExternalHwnd);
  await delay(65);
  simulateCtrlV();
  return { ok: true };
}

async function pastePlainTextToPreviousWindow(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const item = clipboardManager.getItemById(id);
  if (!item) {
    return { ok: false, error: 'Item no longer exists' };
  }
  if (typeof item.text !== 'string') {
    return pasteItemToPreviousWindow(id);
  }

  const activeClip = item.isSnippet ? clipboard.readText() : '';
  const resolved = item.isSnippet
    ? resolveSnippetPlaceholders(item.text, { clipboardText: activeClip })
    : item.text;
  const plainText = stripInvisibleChars(resolved).replace(/\r\n/g, '\n');

  const res = clipboardManager.copyRawText(plainText, false);
  if (!res.ok) return res;

  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.hide();
  }

  restoreForegroundWindow(lastExternalHwnd);
  await delay(65);
  simulateCtrlV();
  return { ok: true };
}

async function pasteNextFromQueue(): Promise<void> {
  prunePasteQueue();
  if (pasteQueueIds.length === 0) {
    miniHud.show('Paste queue empty', 'warning');
    return;
  }

  const [nextId, ...rest] = pasteQueueIds;
  pasteQueueIds = rest;
  broadcastState();

  const res = await clipboardManager.copyItemToClipboard(nextId, false);
  if (!res.ok) {
    miniHud.show(res.error ?? 'Queued item unavailable', 'warning');
    return;
  }

  await delay(25);
  simulateCtrlV();

  const remaining = pasteQueueIds.length;
  miniHud.show(
    remaining > 0 ? `Pasted · ${remaining} left in queue` : 'Pasted last queued item',
    'success'
  );
}

async function triggerScreenRegionOcr(): Promise<void> {
  if (ocrOverlay.isActive() || colorPickerOverlay.isActive()) return;

  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.hide();
    await delay(140);
  }

  const opened = await ocrOverlay.openOnActiveMonitor();
  if (!opened) {
    miniHud.show('Unable to capture screen for OCR', 'warning');
  }
}

async function triggerScreenColorPicker(): Promise<void> {
  if (colorPickerOverlay.isActive() || ocrOverlay.isActive()) return;

  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.hide();
    await delay(140);
  }

  const opened = await colorPickerOverlay.openOnActiveMonitor();
  if (!opened) {
    miniHud.show('Unable to capture screen for Color Picker', 'warning');
  }
}

function applyLaunchAtStartup(enabled: boolean): void {
  try {
    if (app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: app.getPath('exe'),
        args: enabled ? [STARTUP_HIDDEN_ARG] : [],
      });
    } else {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath,
        args: enabled
          ? [path.resolve(app.getAppPath()), STARTUP_HIDDEN_ARG]
          : [path.resolve(app.getAppPath())],
      });
    }
  } catch (err) {
    console.warn('[main] Unable to apply login item settings:', err);
  }
}

function setWindowPinned(nextPinned: boolean): boolean {
  settings = { ...settings, windowPinned: nextPinned };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(nextPinned, 'floating');
  }
  void storage.saveSettings(settings);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('velt:settings-updated', settings);
  }
  broadcastState();
  return nextPinned;
}

function createMainWindow(showWhenReady: boolean): void {
  const iconPath = resolveBuildAsset('icon.ico');
  const preloadPath = path.join(__dirname, 'preload.js');
  const initialW = settings.windowSize?.width ?? DEFAULT_WIDTH;
  const initialH = settings.windowSize?.height ?? DEFAULT_HEIGHT;

  mainWindow = new BrowserWindow({
    width: initialW,
    height: initialH,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    resizable: true,
    maximizable: false,
    minimizable: true,
    fullscreenable: false,
    frame: false,
    alwaysOnTop: settings.windowPinned,
    show: false,
    title: 'Velt',
    icon: fs.existsSync(iconPath) ? iconPath : resolveBuildAsset('icon.png'),
    backgroundColor: settings.theme === 'dark' ? '#121214' : '#f7f8fa',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (settings.windowPinned) {
    mainWindow.setAlwaysOnTop(true, 'floating');
  }

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    positionWindowOnActiveMonitor(mainWindow);
    if (showWhenReady) {
      mainWindow.show();
    }
  });

  mainWindow.on('resize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (resizeSaveTimer) clearTimeout(resizeSaveTimer);
    resizeSaveTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const [w, h] = mainWindow.getSize();
      settings = {
        ...settings,
        windowSize: {
          width: Math.max(MIN_WIDTH, w),
          height: Math.max(MIN_HEIGHT, h),
        },
      };
      void storage.saveSettings(settings);
    }, 250);
  });

  mainWindow.on('blur', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (
      !settings.windowPinned &&
      !nativeDialogOpen &&
      !ocrOverlay.isActive() &&
      !colorPickerOverlay.isActive()
    ) {
      mainWindow.hide();
    }
  });

  mainWindow.on('show', () => {
    cancelIdleTrim();
  });

  mainWindow.on('hide', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('velt:window-hidden');
    }
    scheduleIdleTrim();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    if (resizeSaveTimer) {
      clearTimeout(resizeSaveTimer);
      resizeSaveTimer = null;
    }
    mainWindow = null;
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    const indexHtml = path.resolve(__dirname, '..', '..', 'dist', 'index.html');
    void mainWindow.loadFile(indexHtml);
  }
}

function refreshTrayMenu(): void {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open',
      accelerator: settings.shortcuts.toggleWindow || undefined,
      click: () => showMainWindow(),
    },
    {
      label: 'Screen Region OCR',
      accelerator: settings.shortcuts.screenOcr || undefined,
      click: () => void triggerScreenRegionOcr(),
    },
    {
      label: `Paste Next from Queue (${pasteQueueIds.length})`,
      accelerator: settings.shortcuts.pasteQueueNext || undefined,
      enabled: pasteQueueIds.length > 0,
      click: () => void pasteNextFromQueue(),
    },
    {
      label: settings.paused ? 'Resume Recording' : 'Pause Recording',
      accelerator: settings.shortcuts.togglePause || undefined,
      click: () => setPaused(!settings.paused, true),
    },
    {
      label: 'Toggle Floating Button',
      accelerator: settings.shortcuts.toggleFloating || undefined,
      type: 'checkbox',
      checked: floatingController.isVisible(),
      click: () => setFloatingVisible(!floatingController.isVisible()),
    },
    {
      label: 'Settings',
      click: () => {
        showMainWindow();
        mainWindow?.webContents.send('velt:open-settings');
      },
    },
    { type: 'separator' },
    {
      label: 'Exit',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray(): void {
  const trayIconFile = resolveBuildAsset('icon-32.png');
  const fallbackIcon = resolveBuildAsset('icon.png');
  const iconImage = nativeImage.createFromPath(
    fs.existsSync(trayIconFile) ? trayIconFile : fallbackIcon
  );
  tray = new Tray(iconImage.resize({ width: 16, height: 16 }));
  tray.setToolTip('Velt');
  tray.on('click', () => toggleMainWindow());
  refreshTrayMenu();
}

function registerShortcutSafely(
  key: GlobalShortcutKey,
  accelerator: string,
  label: string,
  handler: () => void
): ShortcutStatus {
  if (!accelerator || !accelerator.trim()) {
    return { key, accelerator: '', label, registered: false };
  }
  try {
    const registered = globalShortcut.register(accelerator, handler);
    if (!registered) {
      console.warn(`[shortcuts] Conflict registering ${accelerator} (${label})`);
    }
    return { key, accelerator, label, registered };
  } catch (err) {
    console.warn(`[shortcuts] Error registering ${accelerator}:`, err);
    return { key, accelerator, label, registered: false };
  }
}

function registerGlobalShortcuts(notifyConflicts = true): void {
  globalShortcut.unregisterAll();
  const sc = settings.shortcuts;

  shortcutStatuses = [
    registerShortcutSafely('toggleWindow', sc.toggleWindow, 'Show / Hide Velt Window', () =>
      toggleMainWindow()
    ),
    registerShortcutSafely('toggleFloating', sc.toggleFloating, 'Toggle Floating Button', () =>
      setFloatingVisible(!floatingController.isVisible())
    ),
    registerShortcutSafely('togglePause', sc.togglePause, 'Pause / Incognito Mode', () =>
      setPaused(!settings.paused, true)
    ),
    registerShortcutSafely(
      'convertClipboard',
      sc.convertClipboard,
      'Convert Clipboard AR ↔ EN',
      () => convertClipboardInPlace(true)
    ),
    registerShortcutSafely('screenOcr', sc.screenOcr, 'Screen Region OCR & QR (AR + EN)', () => {
      void triggerScreenRegionOcr();
    }),
    registerShortcutSafely(
      'screenColorPicker',
      sc.screenColorPicker,
      'Screen Color Picker (#HEX)',
      () => {
        void triggerScreenColorPicker();
      }
    ),
    registerShortcutSafely('pasteQueueNext', sc.pasteQueueNext, 'Paste Next from Queue (FIFO)', () => {
      void pasteNextFromQueue();
    }),
    registerShortcutSafely('cleanClipboard', sc.cleanClipboard, 'Quick Clean Clipboard Text', () =>
      cleanClipboardInPlace(true)
    ),
  ];

  const conflicts = shortcutStatuses.filter((s) => !s.registered && s.accelerator);
  if (notifyConflicts && conflicts.length > 0) {
    const names = conflicts.map((c) => c.accelerator).join(', ');
    setTimeout(() => {
      sendToast(`Global shortcut conflict (${names}) — customize in Settings.`, 'warning');
    }, 1000);
  }
}

function handleFloatingAction(action: FloatingAction): void {
  switch (action) {
    case 'toggle-main':
      toggleMainWindow();
      break;
    case 'toggle-pause':
      setPaused(!settings.paused, true);
      break;
    case 'hide-button':
      setFloatingVisible(false);
      break;
    case 'screen-ocr':
      void triggerScreenRegionOcr();
      break;
    case 'convert-ar-en':
      convertClipboardInPlace(true);
      break;
  }
}

function registerAssetProtocol(): void {
  protocol.handle('velt-asset', async (request) => {
    try {
      const parsed = new URL(request.url);
      const rawName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
      const isThumb = parsed.searchParams.get('thumb') === '1';
      const fullPath = isThumb
        ? await storage.ensureThumbnail(rawName)
        : storage.getAssetPath(rawName);
      if (!fullPath || !fs.existsSync(fullPath)) {
        return new Response('Not found', { status: 404 });
      }
      const data = await fs.promises.readFile(fullPath);
      return new Response(new Uint8Array(data), {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'private, max-age=3600',
        },
      });
    } catch {
      return new Response('Invalid asset request', { status: 400 });
    }
  });
}

function sanitizeShortcuts(
  current: GlobalShortcutConfig,
  incoming: Partial<GlobalShortcutConfig>
): GlobalShortcutConfig {
  const next: GlobalShortcutConfig = { ...current };
  (Object.keys(DEFAULT_SHORTCUTS) as GlobalShortcutKey[]).forEach((key) => {
    const val = incoming[key];
    if (typeof val === 'string' && val.length <= 40) {
      next[key] = val.trim();
    }
  });
  return next;
}

function registerIpcHandlers(): void {
  ipcMain.handle('clipboard:get-history', (_event, query?: string) =>
    clipboardManager.getSummaryItems(query, settings.collections)
  );

  ipcMain.handle('clipboard:get-item-detail', (_event, id: string) => {
    if (typeof id !== 'string') return null;
    return clipboardManager.getItemById(id) ?? null;
  });

  ipcMain.handle('settings:get', () => settings);

  ipcMain.handle('settings:update', (_event, partial: Partial<VeltSettings>) => {
    const prev = settings;
    const sanitized: Partial<VeltSettings> = {};

    if (partial.theme === 'dark' || partial.theme === 'light') {
      sanitized.theme = partial.theme;
    }
    if (
      typeof partial.historyCap === 'number' &&
      Number.isFinite(partial.historyCap) &&
      partial.historyCap >= 50 &&
      partial.historyCap <= 3000
    ) {
      sanitized.historyCap = Math.round(partial.historyCap);
    }
    if (
      typeof partial.autoExpireHours === 'number' &&
      [0, 1, 6, 12, 24, 168, 720, 2160].includes(partial.autoExpireHours)
    ) {
      sanitized.autoExpireHours = partial.autoExpireHours;
    }
    if (typeof partial.launchAtStartup === 'boolean') {
      sanitized.launchAtStartup = partial.launchAtStartup;
    }
    if (typeof partial.keepPinnedOnTop === 'boolean') {
      sanitized.keepPinnedOnTop = partial.keepPinnedOnTop;
    }
    if (typeof partial.alwaysPastePlainText === 'boolean') {
      sanitized.alwaysPastePlainText = partial.alwaysPastePlainText;
    }
    if (typeof partial.floatingEnabled === 'boolean') {
      sanitized.floatingEnabled = partial.floatingEnabled;
    }
    if (typeof partial.onboardingDismissed === 'boolean') {
      sanitized.onboardingDismissed = partial.onboardingDismissed;
    }
    if (typeof partial.paused === 'boolean') {
      sanitized.paused = partial.paused;
    }
    if (partial.windowPositionMode === 'center' || partial.windowPositionMode === 'cursor') {
      sanitized.windowPositionMode = partial.windowPositionMode;
    }
    if (partial.guideLanguage === 'en' || partial.guideLanguage === 'ar') {
      sanitized.guideLanguage = partial.guideLanguage;
    }
    if (typeof partial.lastExportDir === 'string' && partial.lastExportDir.trim().length > 0) {
      sanitized.lastExportDir = partial.lastExportDir.trim();
    }
    if (Array.isArray(partial.excludedApps)) {
      sanitized.excludedApps = partial.excludedApps
        .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
        .map((entry) => entry.trim());
    }
    if (partial.shortcuts && typeof partial.shortcuts === 'object') {
      sanitized.shortcuts = sanitizeShortcuts(prev.shortcuts, partial.shortcuts);
    }

    settings = { ...settings, ...sanitized };

    if (settings.historyCap !== prev.historyCap) {
      clipboardManager.setHistoryCap(settings.historyCap);
    }
    if (settings.autoExpireHours !== prev.autoExpireHours) {
      clipboardManager.setAutoExpireHours(settings.autoExpireHours);
    }
    if (settings.paused !== prev.paused) {
      clipboardManager.setPaused(settings.paused);
      floatingController.updatePaused(settings.paused);
    }
    if (sanitized.excludedApps) {
      clipboardManager.setExcludedApps(settings.excludedApps);
    }
    if (sanitized.shortcuts) {
      registerGlobalShortcuts(false);
    }
    if (settings.launchAtStartup !== prev.launchAtStartup) {
      applyLaunchAtStartup(settings.launchAtStartup);
    }
    if (settings.floatingEnabled !== prev.floatingEnabled) {
      if (settings.floatingEnabled) floatingController.create();
      else floatingController.destroy();
    }
    if (settings.theme !== prev.theme && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(settings.theme === 'dark' ? '#121214' : '#f7f8fa');
    }

    void storage.saveSettings(settings);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('velt:settings-updated', settings);
    }
    broadcastState();
    return settings;
  });

  ipcMain.handle('app:get-state', () => buildAppState());

  ipcMain.handle('clipboard:copy-item', (_event, id: string) => {
    if (typeof id !== 'string') return { ok: false, error: 'Invalid item id' };
    return clipboardManager.copyItemToClipboard(id);
  });

  ipcMain.handle('clipboard:paste-item', (_event, id: string) => {
    if (typeof id !== 'string') return { ok: false, error: 'Invalid item id' };
    return pasteItemToPreviousWindow(id);
  });

  ipcMain.handle('clipboard:paste-plain', (_event, id: string) => {
    if (typeof id !== 'string') return { ok: false, error: 'Invalid item id' };
    return pastePlainTextToPreviousWindow(id);
  });

  ipcMain.handle('clipboard:copy-and-hide', async (_event, id: string) => {
    if (typeof id !== 'string') return { ok: false, error: 'Invalid item id' };
    const res = await clipboardManager.copyItemToClipboard(id);
    if (res.ok && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.hide();
    }
    return res;
  });

  ipcMain.handle('clipboard:copy-raw', (_event, text: string, recordInHistory = false) => {
    if (typeof text !== 'string') return { ok: false, error: 'Invalid text payload' };
    return clipboardManager.copyRawText(text, Boolean(recordInHistory));
  });

  ipcMain.handle('clipboard:toggle-pin', (_event, id: string) => {
    if (typeof id !== 'string') return clipboardManager.getSummaryItems();
    return clipboardManager.togglePin(id);
  });

  ipcMain.handle('collection:assign', (_event, id: string, collectionId: string | null) => {
    if (typeof id !== 'string') return clipboardManager.getSummaryItems();
    return clipboardManager.assignCollection(id, collectionId);
  });

  ipcMain.handle('collection:create', (_event, name: string, color?: string) => {
    const trimmed = typeof name === 'string' ? name.trim().slice(0, 24) : '';
    if (!trimmed) return settings;
    const exists = settings.collections.some(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) return settings;
    const palette = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#64748B'];
    const pickedColor =
      typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
        ? color
        : palette[settings.collections.length % palette.length];
    const id = `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`;
    settings = {
      ...settings,
      collections: [...settings.collections, { id, name: trimmed, color: pickedColor }],
    };
    void storage.saveSettings(settings);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('velt:settings-updated', settings);
    }
    return settings;
  });

  ipcMain.on('clipboard:start-drag', (event, id: string) => {
    if (typeof id !== 'string') return;
    const item = clipboardManager.getItemById(id);
    if (!item) return;

    const dragIconFile = resolveBuildAsset('icon-32.png');
    const fallbackIcon = resolveBuildAsset('icon.png');
    const dragIcon = nativeImage
      .createFromPath(fs.existsSync(dragIconFile) ? dragIconFile : fallbackIcon)
      .resize({ width: 32, height: 32 });

    if (item.type === 'image' && item.assetFile) {
      const diskPath = storage.getAssetPath(item.assetFile);
      if (!diskPath || !fs.existsSync(diskPath)) return;
      const thumb = nativeImage.createFromPath(diskPath).resize({ width: 48, height: 48 });
      event.sender.startDrag({
        file: diskPath,
        icon: thumb.isEmpty() ? dragIcon : thumb,
      });
      return;
    }

    if (item.type === 'files' && item.files && item.files.length > 0) {
      const validFiles = item.files.map((f) => f.path).filter((p) => fs.existsSync(p));
      if (validFiles.length === 0) return;
      event.sender.startDrag({
        file: validFiles[0],
        files: validFiles,
        icon: dragIcon,
      });
    }
  });

  ipcMain.handle('clipboard:update-text', (_event, id: string, text: string) => {
    if (typeof id !== 'string' || typeof text !== 'string') return clipboardManager.getSummaryItems();
    return clipboardManager.updateItemText(id, text);
  });

  ipcMain.handle('clipboard:save-snippet', (_event, input: SnippetSaveInput) => {
    if (!input || typeof input.text !== 'string') return clipboardManager.getSummaryItems();
    return clipboardManager.saveSnippet(input);
  });

  ipcMain.handle('clipboard:merge-items', (_event, ids: string[], separator: string) => {
    if (!Array.isArray(ids) || typeof separator !== 'string') {
      return { items: clipboardManager.getSummaryItems() };
    }
    return clipboardManager.mergeItems(ids, separator);
  });

  ipcMain.handle('clipboard:save-image-as', async (_event, id: string) => {
    if (typeof id !== 'string') return { ok: false, error: 'Invalid item id' };
    const srcPath = clipboardManager.getAssetDiskPath(id);
    if (!srcPath) {
      return { ok: false, error: 'Image file missing on disk' };
    }

    const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const dialogOpts: Electron.SaveDialogOptions = {
      title: 'Save Clipboard Image as PNG',
      defaultPath: `velt-image-${Date.now()}.png`,
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    };
    nativeDialogOpen = true;
    let result: Electron.SaveDialogReturnValue;
    try {
      result = parent
        ? await dialog.showSaveDialog(parent, dialogOpts)
        : await dialog.showSaveDialog(dialogOpts);
    } finally {
      nativeDialogOpen = false;
    }

    if (result.canceled || !result.filePath) {
      return { ok: false };
    }

    try {
      await fs.promises.copyFile(srcPath, result.filePath);
      return { ok: true, filePath: result.filePath };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save PNG file',
      };
    }
  });

  ipcMain.handle(
    'clipboard:export-item',
    async (_event, id: string, format: ExportFormat): Promise<ExportResult> => {
      if (typeof id !== 'string' || typeof format !== 'string') {
        return { ok: false, error: 'Invalid export request' };
      }

      const item = clipboardManager.getItemById(id);
      if (!item) {
        return { ok: false, error: 'Clipboard item no longer exists' };
      }

      const options = getAvailableExportFormats(item);
      const chosen = options.find((opt) => opt.format === format);
      if (!chosen) {
        return { ok: false, error: `Unsupported export format: ${format}` };
      }

      const srcAssetPath = item.type === 'image' ? clipboardManager.getAssetDiskPath(id) : null;
      if (item.type === 'image' && !srcAssetPath) {
        return { ok: false, error: 'Image file missing on disk' };
      }

      const baseDir =
        settings.lastExportDir && fs.existsSync(settings.lastExportDir)
          ? settings.lastExportDir
          : app.getPath('documents');
      const defaultFile = buildDefaultExportFilename(item, chosen.ext);

      const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
      const dialogOpts: Electron.SaveDialogOptions = {
        title: `Save As ${chosen.label}`,
        defaultPath: path.join(baseDir, defaultFile),
        filters: [{ name: chosen.filterName, extensions: [chosen.ext] }],
      };

      nativeDialogOpen = true;
      let result: Electron.SaveDialogReturnValue;
      try {
        result = parent
          ? await dialog.showSaveDialog(parent, dialogOpts)
          : await dialog.showSaveDialog(dialogOpts);
      } finally {
        nativeDialogOpen = false;
      }

      if (result.canceled || !result.filePath) {
        return { ok: false };
      }

      try {
        const exportRes = await exportClipboardItem({
          item,
          format,
          targetPath: result.filePath,
          srcAssetPath,
        });

        if (exportRes.ocrText) {
          clipboardManager.setItemOcrText(item.id, exportRes.ocrText);
        }

        const nextDir = path.dirname(result.filePath);
        if (nextDir && nextDir !== settings.lastExportDir) {
          settings = { ...settings, lastExportDir: nextDir };
          void storage.saveSettings(settings);
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('velt:settings-updated', settings);
          }
        }

        return {
          ok: true,
          filePath: result.filePath,
          fileName: path.basename(result.filePath),
          ocrExtracted: Boolean(exportRes.ocrText),
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Export failed',
        };
      }
    }
  );

  ipcMain.handle('queue:add', (_event, ids: string[]) => {
    if (!Array.isArray(ids)) return pasteQueueIds;
    const existingSet = new Set(pasteQueueIds);
    for (const id of ids) {
      if (typeof id === 'string' && !existingSet.has(id)) {
        pasteQueueIds.push(id);
        existingSet.add(id);
      }
    }
    prunePasteQueue();
    broadcastState();
    return pasteQueueIds;
  });

  ipcMain.handle('queue:remove', (_event, id: string) => {
    if (typeof id === 'string') {
      pasteQueueIds = pasteQueueIds.filter((entry) => entry !== id);
      broadcastState();
    }
    return pasteQueueIds;
  });

  ipcMain.handle('queue:clear', () => {
    pasteQueueIds = [];
    broadcastState();
    return pasteQueueIds;
  });

  ipcMain.handle('queue:toggle-mode', () => {
    queueMode = !queueMode;
    broadcastState();
    return queueMode;
  });

  ipcMain.handle('ocr:trigger-screen', () => triggerScreenRegionOcr());

  ipcMain.handle('color-picker:trigger', () => triggerScreenColorPicker());

  ipcMain.handle(
    'ocr:run-image',
    async (_event, id: string, preprocessedPngBytes: Uint8Array): Promise<OcrResult> => {
      if (typeof id !== 'string' || !preprocessedPngBytes || preprocessedPngBytes.length === 0) {
        return { ok: false, error: 'Invalid OCR image payload' };
      }

      try {
        const text = await recognizePngBuffer(Buffer.from(preprocessedPngBytes));
        if (!text) {
          return { ok: false, error: 'No text detected in image' };
        }
        clipboardManager.setItemOcrText(id, text);
        clipboardManager.copyRawText(text, true, {
          sourceApp: 'Image OCR',
          sourceExe: 'velt.exe',
        });
        return { ok: true, text };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'OCR processing failed',
        };
      }
    }
  );

  ipcMain.handle('qr:scan-image', async (_event, id: string): Promise<OcrResult> => {
    if (typeof id !== 'string') {
      return { ok: false, error: 'Invalid item id' };
    }
    const diskPath = clipboardManager.getAssetDiskPath(id);
    if (!diskPath) {
      return { ok: false, error: 'Image file missing on disk' };
    }
    try {
      const qrText = await decodeQrFromFile(diskPath);
      if (!qrText) {
        return { ok: false, error: 'No QR code detected in image' };
      }
      clipboardManager.copyRawText(qrText, true, {
        sourceApp: 'QR Scanner',
        sourceExe: 'velt.exe',
      });
      return { ok: true, text: qrText };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'QR scan failed',
      };
    }
  });

  ipcMain.handle('backup:export', async (): Promise<BackupSummary> => {
    const items = clipboardManager.exportPinnedAndSnippets();
    const today = new Date().toISOString().slice(0, 10);
    const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const dialogOpts: Electron.SaveDialogOptions = {
      title: 'Export Velt Backup',
      defaultPath: `velt-backup-${today}.json`,
      filters: [{ name: 'Velt JSON Backup', extensions: ['json'] }],
    };
    nativeDialogOpen = true;
    let result: Electron.SaveDialogReturnValue;
    try {
      result = parent
        ? await dialog.showSaveDialog(parent, dialogOpts)
        : await dialog.showSaveDialog(dialogOpts);
    } finally {
      nativeDialogOpen = false;
    }

    if (result.canceled || !result.filePath) {
      return { ok: false };
    }

    try {
      const payload = {
        app: 'Velt',
        version: 2,
        exportedAt: new Date().toISOString(),
        items,
        collections: settings.collections,
        settings: {
          theme: settings.theme,
          historyCap: settings.historyCap,
          autoExpireHours: settings.autoExpireHours,
          keepPinnedOnTop: settings.keepPinnedOnTop,
          alwaysPastePlainText: settings.alwaysPastePlainText,
          launchAtStartup: settings.launchAtStartup,
          floatingEnabled: settings.floatingEnabled,
          windowPositionMode: settings.windowPositionMode,
          guideLanguage: settings.guideLanguage,
          excludedApps: settings.excludedApps,
          shortcuts: settings.shortcuts,
        },
      };
      await fs.promises.writeFile(result.filePath, JSON.stringify(payload, null, 2), 'utf8');
      return { ok: true, filePath: result.filePath, exportedCount: items.length };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Export failed',
      };
    }
  });

  ipcMain.handle('backup:import', async (): Promise<BackupSummary> => {
    const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const dialogOpts: Electron.OpenDialogOptions = {
      title: 'Import Velt Backup',
      properties: ['openFile'],
      filters: [{ name: 'Velt JSON Backup', extensions: ['json'] }],
    };
    nativeDialogOpen = true;
    let result: Electron.OpenDialogReturnValue;
    try {
      result = parent
        ? await dialog.showOpenDialog(parent, dialogOpts)
        : await dialog.showOpenDialog(dialogOpts);
    } finally {
      nativeDialogOpen = false;
    }

    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false };
    }

    try {
      const raw = await fs.promises.readFile(result.filePaths[0], 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      const obj =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as {
              items?: unknown[];
              collections?: unknown[];
              settings?: Partial<VeltSettings>;
            })
          : null;
      const list = Array.isArray(parsed)
        ? parsed
        : obj && Array.isArray(obj.items)
          ? obj.items
          : null;

      if (!list) {
        return { ok: false, error: 'Invalid backup file format' };
      }

      const importedCount = clipboardManager.importPinnedAndSnippets(list);

      let nextCollections = [...settings.collections];
      if (obj && Array.isArray(obj.collections)) {
        const existingIds = new Set(nextCollections.map((c) => c.id));
        const existingNames = new Set(nextCollections.map((c) => c.name.toLowerCase()));
        for (const rawCol of obj.collections) {
          if (!rawCol || typeof rawCol !== 'object') continue;
          const c = rawCol as { id?: unknown; name?: unknown; color?: unknown };
          if (
            typeof c.id === 'string' &&
            typeof c.name === 'string' &&
            typeof c.color === 'string' &&
            c.name.trim() &&
            !existingIds.has(c.id) &&
            !existingNames.has(c.name.trim().toLowerCase())
          ) {
            nextCollections.push({ id: c.id, name: c.name.trim(), color: c.color });
            existingIds.add(c.id);
            existingNames.add(c.name.trim().toLowerCase());
          }
        }
      }

      if (obj?.settings && typeof obj.settings === 'object') {
        const inc = obj.settings;
        const mergedExcluded = Array.isArray(inc.excludedApps)
          ? Array.from(
              new Set([
                ...settings.excludedApps,
                ...inc.excludedApps.filter((a): a is string => typeof a === 'string' && a.trim().length > 0),
              ])
            )
          : settings.excludedApps;
        settings = {
          ...settings,
          theme: inc.theme === 'light' || inc.theme === 'dark' ? inc.theme : settings.theme,
          historyCap:
            typeof inc.historyCap === 'number' && inc.historyCap >= 50 && inc.historyCap <= 3000
              ? inc.historyCap
              : settings.historyCap,
          autoExpireHours:
            typeof inc.autoExpireHours === 'number' &&
            [0, 1, 6, 12, 24, 168, 720, 2160].includes(inc.autoExpireHours)
              ? inc.autoExpireHours
              : settings.autoExpireHours,
          keepPinnedOnTop:
            typeof inc.keepPinnedOnTop === 'boolean'
              ? inc.keepPinnedOnTop
              : settings.keepPinnedOnTop,
          alwaysPastePlainText:
            typeof inc.alwaysPastePlainText === 'boolean'
              ? inc.alwaysPastePlainText
              : settings.alwaysPastePlainText,
          windowPositionMode:
            inc.windowPositionMode === 'cursor' || inc.windowPositionMode === 'center'
              ? inc.windowPositionMode
              : settings.windowPositionMode,
          guideLanguage:
            inc.guideLanguage === 'ar' || inc.guideLanguage === 'en'
              ? inc.guideLanguage
              : settings.guideLanguage,
          excludedApps: mergedExcluded,
          shortcuts:
            inc.shortcuts && typeof inc.shortcuts === 'object'
              ? sanitizeShortcuts(settings.shortcuts, inc.shortcuts)
              : settings.shortcuts,
          collections: nextCollections,
        };
        clipboardManager.setHistoryCap(settings.historyCap);
        clipboardManager.setAutoExpireHours(settings.autoExpireHours);
        clipboardManager.setExcludedApps(settings.excludedApps);
        registerGlobalShortcuts(false);
      } else {
        settings = { ...settings, collections: nextCollections };
      }

      void storage.saveSettings(settings);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('velt:settings-updated', settings);
      }
      broadcastState();

      return { ok: true, filePath: result.filePaths[0], importedCount };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Import failed',
      };
    }
  });

  ipcMain.handle('clipboard:soft-delete', (_event, id: string) => {
    if (typeof id !== 'string') {
      return { items: clipboardManager.getSummaryItems(), undoGraceMs: UNDO_GRACE_MS };
    }
    const items = clipboardManager.softDelete(id);
    pasteQueueIds = pasteQueueIds.filter((qid) => qid !== id);
    broadcastState();
    return { items, undoGraceMs: UNDO_GRACE_MS };
  });

  ipcMain.handle('clipboard:restore-delete', (_event, id: string) => {
    if (typeof id !== 'string') return clipboardManager.getSummaryItems();
    return clipboardManager.restoreDeleted(id);
  });

  ipcMain.handle('clipboard:commit-delete', async (_event, id: string) => {
    if (typeof id !== 'string') return;
    await clipboardManager.commitDelete(id);
  });

  ipcMain.handle('clipboard:clear-unpinned', () => {
    const remaining = clipboardManager.clearUnpinned();
    prunePasteQueue();
    broadcastState();
    return remaining;
  });

  ipcMain.handle('window:hide', () => {
    mainWindow?.hide();
  });

  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:toggle-pin', () => setWindowPinned(!settings.windowPinned));

  ipcMain.handle('floating:toggle', () => setFloatingVisible(!floatingController.isVisible()));

  ipcMain.handle('clipboard:toggle-paused', () => setPaused(!settings.paused, false));

  ipcMain.handle('shell:open-external', async (_event, rawUrl: string) => {
    if (typeof rawUrl !== 'string') return false;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }
      await shell.openExternal(parsed.toString());
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('shell:reveal-path', (_event, targetPath: string) => {
    if (typeof targetPath !== 'string' || !targetPath.trim()) return false;
    try {
      shell.showItemInFolder(targetPath);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('updater:get-state', () => updater.getState());

  ipcMain.handle('updater:check', () => updater.checkForUpdates());

  ipcMain.handle('updater:download', () => updater.downloadUpdate());

  ipcMain.handle('updater:install', () => {
    updater.quitAndInstall();
  });
}

function cleanupBeforeExit(): void {
  isQuitting = true;
  cancelIdleTrim();
  globalShortcut.unregisterAll();
  clipboardManager?.stop();
  floatingController?.destroy();
  miniHud?.destroy();
  ocrOverlay?.close();
  colorPickerOverlay?.close();
  if (tray) {
    tray.destroy();
    tray = null;
  }
  void terminateOcrWorker();
}

if (gotSingleInstanceLock) {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.velt.clipboard');

    storage = new VeltStorage();
    settings = storage.loadSettings();
    applyLaunchAtStartup(settings.launchAtStartup);

    registerAssetProtocol();

    clipboardManager = new ClipboardManager({
      storage,
      historyCap: settings.historyCap,
      autoExpireHours: settings.autoExpireHours,
      paused: settings.paused,
      excludedApps: settings.excludedApps,
      onChange: (items) => {
        prunePasteQueue();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('velt:history-updated', items);
        }
        broadcastState();
      },
      onCaptured: (item) => {
        if (queueMode && !pasteQueueIds.includes(item.id)) {
          pasteQueueIds.push(item.id);
          broadcastState();
        }
      },
    });

    floatingController = new FloatingButtonController({
      iconPath: fs.existsSync(resolveBuildAsset('icon-64.png'))
        ? resolveBuildAsset('icon-64.png')
        : resolveBuildAsset('icon.png'),
      preloadPath: path.join(__dirname, 'floatingPreload.js'),
      getInitialPosition: () => settings.floatingPosition,
      onSavePosition: (pos) => {
        settings = { ...settings, floatingPosition: pos };
        void storage.saveSettings(settings);
      },
      isPaused: () => settings.paused,
      onAction: handleFloatingAction,
    });

    miniHud = new MiniHudController(path.join(__dirname, 'hudPreload.js'));

    ocrOverlay = new OcrOverlayController({
      preloadPath: path.join(__dirname, 'ocrOverlayPreload.js'),
      onCropCaptured: ({ ocrPngBuffer, rawPngBuffer }) => {
        void (async () => {
          try {
            const qrText = await decodeQrFromPngBuffer(rawPngBuffer);
            if (qrText) {
              clipboardManager.copyRawText(qrText, true, {
                sourceApp: 'QR Scanner',
                sourceExe: 'velt.exe',
              });
              miniHud.show('QR Decoded & Copied', 'success');
              return;
            }
          } catch {
            // Fall through to OCR
          }

          miniHud.show('Recognizing text (AR+EN)…', 'info');
          try {
            const text = await recognizePngBuffer(ocrPngBuffer);
            if (!text) {
              miniHud.show('No text or QR detected', 'warning');
              return;
            }
            clipboardManager.copyRawText(text, true, {
              sourceApp: 'Screen OCR',
              sourceExe: 'velt.exe',
            });
            miniHud.show(`OCR copied (${text.length} chars)`, 'success');
          } catch (err) {
            console.error('[ocr] Recognition failed:', err);
            miniHud.show('OCR failed — check tessdata', 'warning');
          }
        })();
      },
      onCancelled: () => {
        // Silent cancel
      },
    });

    colorPickerOverlay = new ColorPickerOverlayController({
      preloadPath: path.join(__dirname, 'colorPickerOverlayPreload.js'),
      onColorPicked: (hex) => {
        clipboardManager.copyRawText(hex, true, {
          sourceApp: 'Color Picker',
          sourceExe: 'velt.exe',
        });
        miniHud.show(`Copied ${hex}`, 'success');
      },
      onCancelled: () => {
        // Silent cancel
      },
    });

    updater = new VeltUpdater({
      onStateChange: (nextState) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('velt:update-status', nextState);
        }
      },
      onBeforeInstall: () => {
        cleanupBeforeExit();
      },
    });

    registerIpcHandlers();

    // Register Tray & Global Shortcuts immediately for instant responsiveness
    createTray();
    registerGlobalShortcuts(true);

    const startHidden = process.argv.includes(STARTUP_HIDDEN_ARG);
    createMainWindow(!startHidden);

    if (settings.floatingEnabled) {
      floatingController.create();
    }

    broadcastState();

    // Defer clipboard polling and orphaned-asset cleanup by 200ms so launch is instantaneous
    setTimeout(() => {
      clipboardManager.start();
      void clipboardManager.cleanupOrphanedAssets();
    }, 200);
  });

  app.on('before-quit', () => {
    cleanupBeforeExit();
  });

  app.on('will-quit', () => {
    cleanupBeforeExit();
  });

  app.on('window-all-closed', () => {
    // Keep Velt running in the system tray on Windows
  });
}

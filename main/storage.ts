import { app, nativeImage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ClipboardItem,
  CollectionTag,
  GlobalShortcutConfig,
  VeltSettings,
} from '../shared/types';

export const DEFAULT_EXCLUDED_APPS = ['KeePass.exe', 'Bitwarden.exe', '1Password.exe'];

export const DEFAULT_COLLECTIONS: CollectionTag[] = [
  { id: 'work', name: 'Work', color: '#3B82F6' },
  { id: 'code', name: 'Code', color: '#10B981' },
  { id: 'replies', name: 'Replies', color: '#F59E0B' },
];

export const DEFAULT_SHORTCUTS: GlobalShortcutConfig = {
  toggleWindow: 'Alt+V',
  toggleFloating: 'Alt+B',
  togglePause: 'Alt+P',
  convertClipboard: 'Alt+L',
  screenOcr: 'Alt+X',
  screenColorPicker: 'Alt+C',
  pasteQueueNext: 'Alt+Q',
  cleanClipboard: '',
};

export const DEFAULT_SETTINGS: VeltSettings = {
  theme: 'dark',
  historyCap: 300,
  autoExpireHours: 0,
  keepPinnedOnTop: true,
  alwaysPastePlainText: false,
  launchAtStartup: false,
  floatingEnabled: false,
  floatingPosition: null,
  windowSize: { width: 840, height: 560 },
  windowPinned: false,
  windowPositionMode: 'center',
  guideLanguage: 'en',
  collections: [...DEFAULT_COLLECTIONS],
  onboardingDismissed: false,
  paused: false,
  excludedApps: [...DEFAULT_EXCLUDED_APPS],
  shortcuts: { ...DEFAULT_SHORTCUTS },
};

export class VeltStorage {
  readonly userDataDir: string;
  readonly assetsDir: string;
  readonly thumbsDir: string;
  readonly historyPath: string;
  readonly settingsPath: string;

  private writeQueue: Promise<void> = Promise.resolve();
  private historySaveTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingHistoryData: string | null = null;

  constructor() {
    this.userDataDir = app.getPath('userData');
    this.assetsDir = path.join(this.userDataDir, 'assets');
    this.thumbsDir = path.join(this.assetsDir, 'thumbs');
    this.historyPath = path.join(this.userDataDir, 'history.json');
    this.settingsPath = path.join(this.userDataDir, 'settings.json');
  }

  ensureDirs(): void {
    fs.mkdirSync(this.userDataDir, { recursive: true });
    fs.mkdirSync(this.assetsDir, { recursive: true });
    fs.mkdirSync(this.thumbsDir, { recursive: true });
  }

  loadSettings(): VeltSettings {
    this.ensureDirs();
    try {
      if (!fs.existsSync(this.settingsPath)) {
        return {
          ...DEFAULT_SETTINGS,
          collections: [...DEFAULT_COLLECTIONS],
          excludedApps: [...DEFAULT_EXCLUDED_APPS],
          shortcuts: { ...DEFAULT_SHORTCUTS },
        };
      }
      const raw = fs.readFileSync(this.settingsPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VeltSettings>;
      const excludedApps = Array.isArray(parsed.excludedApps)
        ? parsed.excludedApps
            .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
            .map((entry) => entry.trim())
        : [...DEFAULT_EXCLUDED_APPS];

      const collections = Array.isArray(parsed.collections)
        ? parsed.collections.filter(
            (c): c is CollectionTag =>
              Boolean(c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.color === 'string')
          )
        : [...DEFAULT_COLLECTIONS];

      const shortcuts: GlobalShortcutConfig = {
        ...DEFAULT_SHORTCUTS,
        ...(parsed.shortcuts && typeof parsed.shortcuts === 'object' ? parsed.shortcuts : {}),
      };

      if (shortcuts.cleanClipboard === 'Alt+Q' && shortcuts.pasteQueueNext === 'Alt+Q') {
        shortcuts.cleanClipboard = '';
      }

      const windowSize =
        parsed.windowSize &&
        typeof parsed.windowSize.width === 'number' &&
        typeof parsed.windowSize.height === 'number'
          ? {
              width: Math.max(720, Math.min(1600, Math.round(parsed.windowSize.width))),
              height: Math.max(480, Math.min(1200, Math.round(parsed.windowSize.height))),
            }
          : { ...DEFAULT_SETTINGS.windowSize };

      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        windowSize,
        windowPinned: Boolean(parsed.windowPinned),
        windowPositionMode: parsed.windowPositionMode === 'cursor' ? 'cursor' : 'center',
        guideLanguage: parsed.guideLanguage === 'ar' ? 'ar' : 'en',
        lastExportDir:
          typeof parsed.lastExportDir === 'string' && parsed.lastExportDir.trim().length > 0
            ? parsed.lastExportDir.trim()
            : undefined,
        collections: collections.length > 0 ? collections : [...DEFAULT_COLLECTIONS],
        excludedApps,
        shortcuts,
        historyCap:
          typeof parsed.historyCap === 'number' && parsed.historyCap >= 50 && parsed.historyCap <= 3000
            ? parsed.historyCap
            : DEFAULT_SETTINGS.historyCap,
        autoExpireHours:
          typeof parsed.autoExpireHours === 'number' &&
          [0, 1, 6, 12, 24, 168, 720, 2160].includes(parsed.autoExpireHours)
            ? parsed.autoExpireHours
            : 0,
        keepPinnedOnTop:
          typeof parsed.keepPinnedOnTop === 'boolean'
            ? parsed.keepPinnedOnTop
            : DEFAULT_SETTINGS.keepPinnedOnTop,
        alwaysPastePlainText: Boolean(parsed.alwaysPastePlainText),
      };
    } catch {
      return {
        ...DEFAULT_SETTINGS,
        collections: [...DEFAULT_COLLECTIONS],
        excludedApps: [...DEFAULT_EXCLUDED_APPS],
        shortcuts: { ...DEFAULT_SHORTCUTS },
      };
    }
  }

  saveSettings(settings: VeltSettings): Promise<void> {
    return this.enqueueAtomicWrite(this.settingsPath, JSON.stringify(settings, null, 2));
  }

  loadHistory(): ClipboardItem[] {
    this.ensureDirs();
    try {
      if (!fs.existsSync(this.historyPath)) {
        return [];
      }
      const raw = fs.readFileSync(this.historyPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const now = Date.now();
      return parsed.filter(
        (item): item is ClipboardItem =>
          Boolean(item && typeof item.id === 'string') &&
          !(typeof item.expiresAt === 'number' && item.expiresAt <= now)
      );
    } catch {
      return [];
    }
  }

  saveHistory(items: ClipboardItem[]): Promise<void> {
    this.pendingHistoryData = JSON.stringify(items);
    if (this.historySaveTimer) {
      clearTimeout(this.historySaveTimer);
    }
    return new Promise((resolve) => {
      this.historySaveTimer = setTimeout(() => {
        this.historySaveTimer = null;
        const data = this.pendingHistoryData;
        this.pendingHistoryData = null;
        if (data !== null) {
          void this.enqueueAtomicWrite(this.historyPath, data).then(resolve);
        } else {
          resolve();
        }
      }, 250);
    });
  }

  flushHistorySync(): void {
    if (this.historySaveTimer) {
      clearTimeout(this.historySaveTimer);
      this.historySaveTimer = null;
    }
    if (this.pendingHistoryData !== null) {
      try {
        this.ensureDirs();
        const tmpPath = `${this.historyPath}.tmp`;
        fs.writeFileSync(tmpPath, this.pendingHistoryData, 'utf8');
        fs.renameSync(tmpPath, this.historyPath);
      } catch (err) {
        console.error('[storage] Sync flush failed:', err);
      }
      this.pendingHistoryData = null;
    }
  }

  async saveImageAsset(contentHash: string, pngBuffer: Buffer): Promise<string> {
    this.ensureDirs();
    const safeName = `${contentHash.slice(0, 24)}.png`;
    const fullPath = path.join(this.assetsDir, safeName);
    if (!fs.existsSync(fullPath)) {
      await fs.promises.writeFile(fullPath, pngBuffer);
    }
    void this.ensureThumbnail(safeName, pngBuffer);
    return safeName;
  }

  getAssetPath(assetFile: string): string | null {
    if (!/^[a-f0-9]+\.png$/i.test(assetFile)) {
      return null;
    }
    const resolved = path.resolve(this.assetsDir, assetFile);
    if (!resolved.startsWith(path.resolve(this.assetsDir))) {
      return null;
    }
    return resolved;
  }

  getThumbPath(assetFile: string): string | null {
    if (!/^[a-f0-9]+\.png$/i.test(assetFile)) {
      return null;
    }
    const resolved = path.resolve(this.thumbsDir, assetFile);
    if (!resolved.startsWith(path.resolve(this.thumbsDir))) {
      return null;
    }
    return resolved;
  }

  async ensureThumbnail(assetFile: string, pngBuffer?: Buffer): Promise<string | null> {
    const thumbPath = this.getThumbPath(assetFile);
    const fullPath = this.getAssetPath(assetFile);
    if (!thumbPath || !fullPath) return null;

    if (fs.existsSync(thumbPath)) {
      return thumbPath;
    }
    if (!pngBuffer && !fs.existsSync(fullPath)) {
      return null;
    }

    try {
      this.ensureDirs();
      const img = pngBuffer ? nativeImage.createFromBuffer(pngBuffer) : nativeImage.createFromPath(fullPath);
      if (img.isEmpty()) return fullPath;
      const size = img.getSize();
      const thumbImg = size.width > 160 ? img.resize({ width: 160 }) : img;
      await fs.promises.writeFile(thumbPath, thumbImg.toPNG());
      return thumbPath;
    } catch {
      return fs.existsSync(fullPath) ? fullPath : null;
    }
  }

  async deleteAssetIfUnreferenced(
    assetFile: string | undefined,
    activeItems: ClipboardItem[],
    pendingUndoItems: ClipboardItem[]
  ): Promise<void> {
    if (!assetFile) return;
    const stillUsed =
      activeItems.some((item) => item.assetFile === assetFile) ||
      pendingUndoItems.some((item) => item.assetFile === assetFile);
    if (stillUsed) return;

    const fullPath = this.getAssetPath(assetFile);
    const thumbPath = this.getThumbPath(assetFile);
    for (const target of [fullPath, thumbPath]) {
      if (!target) continue;
      try {
        await fs.promises.unlink(target);
      } catch {
        // ignore if already removed
      }
    }
  }

  async cleanupOrphanedAssets(
    activeItems: ClipboardItem[],
    pendingUndoItems: ClipboardItem[]
  ): Promise<void> {
    try {
      const referenced = new Set<string>();
      for (const item of activeItems) {
        if (item.assetFile) referenced.add(item.assetFile);
      }
      for (const item of pendingUndoItems) {
        if (item.assetFile) referenced.add(item.assetFile);
      }

      for (const dir of [this.assetsDir, this.thumbsDir]) {
        if (!fs.existsSync(dir)) continue;
        const entries = await fs.promises.readdir(dir, { withFileTypes: true });
        await Promise.all(
          entries.map(async (entry) => {
            if (!entry.isFile()) return;
            if (!referenced.has(entry.name)) {
              try {
                await fs.promises.unlink(path.join(dir, entry.name));
              } catch {
                // ignore individual unlink failures
              }
            }
          })
        );
      }
    } catch {
      // ignore directory scan errors
    }
  }

  private enqueueAtomicWrite(targetPath: string, data: string): Promise<void> {
    this.writeQueue = this.writeQueue
      .then(async () => {
        this.ensureDirs();
        const tmpPath = `${targetPath}.tmp`;
        await fs.promises.writeFile(tmpPath, data, 'utf8');
        await fs.promises.rename(tmpPath, targetPath);
      })
      .catch((err) => {
        console.error('[storage] Atomic write failed:', err);
      });
    return this.writeQueue;
  }
}

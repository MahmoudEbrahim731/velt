import { clipboard, nativeImage } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { detectSensitiveContent } from '../shared/privacy';
import { resolveSnippetPlaceholders } from '../shared/textIntelligence';
import type { ClipboardItem, CollectionTag, SnippetSaveInput } from '../shared/types';
import { getActiveWindowInfo } from './activeWindow';
import { buildCfHdrop, inspectFileEntries, parseCfHdrop } from './cfHdrop';
import { classifyText } from './classifier';
import type { VeltStorage } from './storage';

const SENSITIVE_TTL_MS = 5 * 60 * 1000;
const AUTO_EXPIRE_CHECK_MS = 5 * 60 * 1000;
const SUMMARY_TEXT_LIMIT = 280;

export function toSummaryItem(item: ClipboardItem): ClipboardItem {
  const needsTextTrim = typeof item.text === 'string' && item.text.length > SUMMARY_TEXT_LIMIT;
  const needsOcrTrim = typeof item.ocrText === 'string' && item.ocrText.length > SUMMARY_TEXT_LIMIT;
  if (!needsTextTrim && !needsOcrTrim) {
    return item;
  }
  return {
    ...item,
    text: needsTextTrim ? undefined : item.text,
    ocrText: needsOcrTrim ? undefined : item.ocrText,
    hasFullText: needsTextTrim ? true : item.hasFullText,
    hasFullOcrText: needsOcrTrim ? true : item.hasFullOcrText,
  };
}

function sha256(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export class ClipboardManager {
  private items: ClipboardItem[];
  private storage: VeltStorage;
  private historyCap: number;
  private autoExpireHours: number;
  private paused: boolean;
  private excludedSet: Set<string>;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private expiryTimer: ReturnType<typeof setInterval> | null = null;
  private autoExpireTimer: ReturnType<typeof setInterval> | null = null;
  private pollInFlight = false;
  private lastObservedHash = '';
  private pendingDeletes = new Map<
    string,
    { item: ClipboardItem; timer: ReturnType<typeof setTimeout> }
  >();
  private onChange: (items: ClipboardItem[]) => void;
  private onCaptured?: (item: ClipboardItem) => void;

  constructor(options: {
    storage: VeltStorage;
    historyCap: number;
    autoExpireHours?: number;
    paused: boolean;
    excludedApps: string[];
    onChange: (items: ClipboardItem[]) => void;
    onCaptured?: (item: ClipboardItem) => void;
  }) {
    this.storage = options.storage;
    this.historyCap = options.historyCap;
    this.autoExpireHours = options.autoExpireHours ?? 0;
    this.paused = options.paused;
    this.excludedSet = new Set(options.excludedApps.map((app) => app.toLowerCase()));
    this.onChange = options.onChange;
    this.onCaptured = options.onCaptured;
    this.items = this.storage.loadHistory();
  }

  private seedInitialClipboardHash(): void {
    try {
      const formats = clipboard.availableFormats();
      if (clipboard.has('CF_HDROP')) {
        const paths = parseCfHdrop(clipboard.readBuffer('CF_HDROP'));
        if (paths.length > 0) {
          this.lastObservedHash = sha256(`files:${paths.join('\0')}`);
          return;
        }
      }
      if (formats.some((f) => f.startsWith('image/'))) {
        const img = clipboard.readImage();
        if (!img.isEmpty()) {
          this.lastObservedHash = sha256(Buffer.concat([Buffer.from('image:'), img.toPNG()]));
          return;
        }
      }
      const text = clipboard.readText();
      if (text && text.trim().length > 0) {
        this.lastObservedHash = sha256(`text:${text}`);
      }
    } catch {
      // ignore initial read errors
    }
  }

  start(): void {
    this.seedInitialClipboardHash();
    this.purgeAutoExpiredItems();
    if (!this.pollTimer) {
      this.scheduleNextPoll();
    }
    if (!this.expiryTimer) {
      this.expiryTimer = setInterval(() => {
        this.purgeExpiredSensitiveItems();
      }, 10000);
    }
    if (!this.autoExpireTimer) {
      this.autoExpireTimer = setInterval(() => {
        this.purgeAutoExpiredItems();
      }, AUTO_EXPIRE_CHECK_MS);
    }
  }

  stop(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.expiryTimer) {
      clearInterval(this.expiryTimer);
      this.expiryTimer = null;
    }
    if (this.autoExpireTimer) {
      clearInterval(this.autoExpireTimer);
      this.autoExpireTimer = null;
    }
    for (const pending of this.pendingDeletes.values()) {
      clearTimeout(pending.timer);
    }
    this.pendingDeletes.clear();
    this.storage.flushHistorySync();
  }

  cleanupOrphanedAssets(): Promise<void> {
    const pendingItems = Array.from(this.pendingDeletes.values()).map((p) => p.item);
    return this.storage.cleanupOrphanedAssets(this.items, pendingItems);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.seedInitialClipboardHash();
    }
  }

  setExcludedApps(excludedApps: string[]): void {
    this.excludedSet = new Set(excludedApps.map((app) => app.trim().toLowerCase()).filter(Boolean));
  }

  setHistoryCap(cap: number): void {
    this.historyCap = cap;
    const changed = this.enforceCap();
    if (changed) {
      void this.storage.saveHistory(this.items);
      this.onChange(this.getSummaryItems());
    }
  }

  setAutoExpireHours(hours: number): void {
    this.autoExpireHours = hours;
    this.purgeAutoExpiredItems();
  }

  getItems(): ClipboardItem[] {
    return this.items;
  }

  getSummaryItems(query?: string, collections?: CollectionTag[]): ClipboardItem[] {
    const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
    if (!q) {
      return this.items.map(toSummaryItem);
    }
    const collectionNames = new Map<string, string>();
    if (collections) {
      for (const c of collections) {
        collectionNames.set(c.id, c.name.toLowerCase());
      }
    }
    const matched: ClipboardItem[] = [];
    for (const item of this.items) {
      if (
        (item.snippetTitle && item.snippetTitle.toLowerCase().includes(q)) ||
        item.previewText.toLowerCase().includes(q) ||
        item.sourceApp.toLowerCase().includes(q) ||
        item.sourceExe.toLowerCase().includes(q) ||
        (item.collectionId && collectionNames.get(item.collectionId)?.includes(q)) ||
        (item.text && item.text.toLowerCase().includes(q)) ||
        (item.ocrText && item.ocrText.toLowerCase().includes(q)) ||
        (item.files && item.files.some((f) => f.path.toLowerCase().includes(q)))
      ) {
        matched.push(toSummaryItem(item));
      }
    }
    return matched;
  }

  getItemById(id: string): ClipboardItem | undefined {
    return this.items.find((item) => item.id === id);
  }

  assignCollection(id: string, collectionId: string | null): ClipboardItem[] {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return this.items;

    const existing = this.items[idx];
    const updated: ClipboardItem = {
      ...existing,
      collectionId: collectionId || undefined,
      pinned: collectionId ? true : existing.pinned,
    };
    const next = [...this.items];
    next[idx] = updated;
    this.items = next;
    void this.storage.saveHistory(this.items);
    const summaries = this.getSummaryItems();
    this.onChange(summaries);
    return summaries;
  }

  setItemOcrText(id: string, ocrText: string): ClipboardItem[] {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return this.getSummaryItems();

    const existing = this.items[idx];
    const updated: ClipboardItem = {
      ...existing,
      ocrText: ocrText.trim() || undefined,
    };
    const next = [...this.items];
    next[idx] = updated;
    this.items = next;
    void this.storage.saveHistory(this.items);
    const summaries = this.getSummaryItems();
    this.onChange(summaries);
    return summaries;
  }

  getCounts(): { totalItems: number; unpinnedCount: number; pinnedCount: number } {
    let pinnedCount = 0;
    for (const item of this.items) {
      if (item.pinned || item.isSnippet) pinnedCount += 1;
    }
    return {
      totalItems: this.items.length,
      pinnedCount,
      unpinnedCount: this.items.length - pinnedCount,
    };
  }

  getAssetDiskPath(id: string): string | null {
    const item = this.items.find((entry) => entry.id === id);
    if (!item || !item.assetFile) return null;
    const fullPath = this.storage.getAssetPath(item.assetFile);
    if (!fullPath || !fs.existsSync(fullPath)) return null;
    return fullPath;
  }

  async copyItemToClipboard(
    id: string,
    bumpToTop = true
  ): Promise<{ ok: boolean; error?: string }> {
    const item = this.items.find((entry) => entry.id === id);
    if (!item) {
      return { ok: false, error: 'Item no longer exists' };
    }

    try {
      if (item.type === 'image' && item.assetFile) {
        const fullPath = this.storage.getAssetPath(item.assetFile);
        if (!fullPath || !fs.existsSync(fullPath)) {
          return { ok: false, error: 'Image asset file is missing on disk' };
        }
        const img = nativeImage.createFromPath(fullPath);
        if (img.isEmpty()) {
          return { ok: false, error: 'Failed to load image asset' };
        }
        this.lastObservedHash = item.contentHash;
        clipboard.writeImage(img);
      } else if (item.type === 'files' && item.files && item.files.length > 0) {
        const paths = item.files.map((f) => f.path);
        const hdropBuf = buildCfHdrop(paths);
        this.lastObservedHash = item.contentHash;
        clipboard.clear();
        clipboard.writeBuffer('CF_HDROP', hdropBuf);
      } else if (typeof item.text === 'string') {
        const activeClip = item.isSnippet ? clipboard.readText() : '';
        const outputText = item.isSnippet
          ? resolveSnippetPlaceholders(item.text, { clipboardText: activeClip })
          : item.text;
        this.lastObservedHash = sha256(`text:${outputText}`);
        clipboard.writeText(outputText);
      } else {
        return { ok: false, error: 'Unsupported clipboard item payload' };
      }

      if (bumpToTop) {
        this.bumpItemToTop(item.id);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to write clipboard' };
    }
  }

  copyRawText(
    text: string,
    recordInHistory = false,
    sourceMeta: { sourceApp: string; sourceExe: string } = {
      sourceApp: 'Velt',
      sourceExe: 'velt.exe',
    }
  ): { ok: boolean; error?: string; itemId?: string } {
    try {
      const hash = sha256(`text:${text}`);
      this.lastObservedHash = hash;
      clipboard.writeText(text);

      let itemId: string | undefined;
      if (recordInHistory && text.trim().length > 0) {
        const classified = classifyText(text);
        const sensitivity = detectSensitiveContent(text);
        const recorded = this.upsertCapturedItem(
          {
            type: classified.type,
            category: classified.category,
            contentHash: hash,
            text,
            previewText: classified.previewText,
            colorHex: classified.colorHex,
            languageHint: classified.languageHint,
            charCount: classified.charCount,
            lineCount: classified.lineCount,
            sensitive: sensitivity.sensitive || undefined,
            sensitiveKind: sensitivity.kind,
            expiresAt: sensitivity.sensitive ? Date.now() + SENSITIVE_TTL_MS : undefined,
            sourceApp: sourceMeta.sourceApp,
            sourceExe: sourceMeta.sourceExe,
          },
          false
        );
        itemId = recorded.id;
      }
      return { ok: true, itemId };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to write text' };
    }
  }

  togglePin(id: string): ClipboardItem[] {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return this.getSummaryItems();

    const target = this.items[idx];
    const updated: ClipboardItem = { ...target, pinned: !target.pinned };
    const next = [...this.items];
    next[idx] = updated;
    this.items = next;
    this.enforceCap();
    void this.storage.saveHistory(this.items);
    const summaries = this.getSummaryItems();
    this.onChange(summaries);
    return summaries;
  }

  updateItemText(id: string, nextText: string): ClipboardItem[] {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return this.getSummaryItems();

    const existing = this.items[idx];
    const classified = classifyText(nextText);
    const sensitivity = detectSensitiveContent(nextText);
    const now = Date.now();

    const updated: ClipboardItem = {
      ...existing,
      type: existing.isSnippet ? 'text' : classified.type,
      category: existing.isSnippet ? 'Snippets' : classified.category,
      contentHash: sha256(`text:${nextText}`),
      text: nextText,
      previewText: classified.previewText,
      colorHex: existing.isSnippet ? undefined : classified.colorHex,
      languageHint: existing.isSnippet ? undefined : classified.languageHint,
      charCount: classified.charCount,
      lineCount: classified.lineCount,
      sensitive: sensitivity.sensitive || undefined,
      sensitiveKind: sensitivity.kind,
      expiresAt: sensitivity.sensitive
        ? existing.expiresAt ?? now + SENSITIVE_TTL_MS
        : undefined,
      updatedAt: now,
    };

    const next = [...this.items];
    next[idx] = updated;
    this.items = next;
    void this.storage.saveHistory(this.items);
    const summaries = this.getSummaryItems();
    this.onChange(summaries);
    return summaries;
  }

  saveSnippet(input: SnippetSaveInput): ClipboardItem[] {
    const trimmedTitle = input.title.trim() || 'Untitled Snippet';
    const text = input.text;
    const now = Date.now();
    const hash = sha256(`snippet:${trimmedTitle}:${text}`);
    const charCount = text.length;
    const lineCount = text.length === 0 ? 0 : text.split(/\r?\n/).length;
    const previewText = text.trim().replace(/\s+/g, ' ').slice(0, 180) || trimmedTitle;

    if (input.id) {
      const idx = this.items.findIndex((item) => item.id === input.id);
      if (idx !== -1) {
        const existing = this.items[idx];
        const updated: ClipboardItem = {
          ...existing,
          type: 'text',
          category: 'Snippets',
          isSnippet: true,
          snippetTitle: trimmedTitle,
          pinned: input.pinned ?? existing.pinned,
          collectionId:
            input.collectionId !== undefined ? input.collectionId || undefined : existing.collectionId,
          text,
          previewText,
          contentHash: hash,
          charCount,
          lineCount,
          updatedAt: now,
        };
        const next = [...this.items];
        next[idx] = updated;
        this.items = next;
        void this.storage.saveHistory(this.items);
        const summaries = this.getSummaryItems();
        this.onChange(summaries);
        return summaries;
      }
    }

    const created: ClipboardItem = {
      id: crypto.randomUUID(),
      type: 'text',
      category: 'Snippets',
      isSnippet: true,
      snippetTitle: trimmedTitle,
      pinned: input.pinned ?? true,
      collectionId: input.collectionId || undefined,
      contentHash: hash,
      text,
      previewText,
      charCount,
      lineCount,
      sourceApp: 'Velt Snippet',
      sourceExe: 'velt.exe',
      createdAt: now,
      updatedAt: now,
    };

    this.items = [created, ...this.items];
    this.enforceCap();
    void this.storage.saveHistory(this.items);
    const summaries = this.getSummaryItems();
    this.onChange(summaries);
    return summaries;
  }

  mergeItems(ids: string[], separator: string): { items: ClipboardItem[]; mergedId?: string } {
    const selected: ClipboardItem[] = [];
    for (const id of ids) {
      const found = this.items.find((item) => item.id === id);
      if (found && typeof found.text === 'string') {
        selected.push(found);
      }
    }
    if (selected.length < 2) {
      return { items: this.getSummaryItems() };
    }

    const mergedText = selected.map((item) => item.text!).join(separator);
    const hash = sha256(`text:${mergedText}`);
    const classified = classifyText(mergedText);
    const sensitivity = detectSensitiveContent(mergedText);
    const now = Date.now();
    const mergedId = crypto.randomUUID();

    const created: ClipboardItem = {
      id: mergedId,
      type: classified.type,
      category: classified.category,
      contentHash: hash,
      text: mergedText,
      previewText: classified.previewText,
      colorHex: classified.colorHex,
      languageHint: classified.languageHint,
      charCount: classified.charCount,
      lineCount: classified.lineCount,
      sensitive: sensitivity.sensitive || undefined,
      sensitiveKind: sensitivity.kind,
      expiresAt: sensitivity.sensitive ? now + SENSITIVE_TTL_MS : undefined,
      sourceApp: 'Velt Merge',
      sourceExe: 'velt.exe',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };

    this.lastObservedHash = hash;
    clipboard.writeText(mergedText);
    this.items = [created, ...this.items];
    this.enforceCap();
    void this.storage.saveHistory(this.items);
    const summaries = this.getSummaryItems();
    this.onChange(summaries);
    return { items: summaries, mergedId };
  }

  exportPinnedAndSnippets(): ClipboardItem[] {
    return this.items.filter((item) => (item.pinned || item.isSnippet) && !item.sensitive);
  }

  importPinnedAndSnippets(incoming: unknown[]): number {
    let importedCount = 0;
    const existingHashes = new Set(this.items.map((item) => item.contentHash));
    const additions: ClipboardItem[] = [];

    for (const raw of incoming) {
      if (!raw || typeof raw !== 'object') continue;
      const candidate = raw as Partial<ClipboardItem>;
      if (typeof candidate.text !== 'string' || !candidate.text.trim()) continue;

      const isSnippet = Boolean(candidate.isSnippet);
      const hash =
        typeof candidate.contentHash === 'string' && candidate.contentHash.length > 0
          ? candidate.contentHash
          : sha256(
              isSnippet
                ? `snippet:${candidate.snippetTitle ?? ''}:${candidate.text}`
                : `text:${candidate.text}`
            );

      if (existingHashes.has(hash)) continue;
      existingHashes.add(hash);

      const classified = classifyText(candidate.text);
      const now = Date.now();

      additions.push({
        id: crypto.randomUUID(),
        type: isSnippet ? 'text' : classified.type,
        category: isSnippet ? 'Snippets' : classified.category,
        contentHash: hash,
        text: candidate.text,
        previewText: classified.previewText,
        colorHex: isSnippet ? undefined : classified.colorHex,
        languageHint: isSnippet ? undefined : classified.languageHint,
        charCount: classified.charCount,
        lineCount: classified.lineCount,
        pinned: candidate.pinned ?? true,
        isSnippet,
        snippetTitle: typeof candidate.snippetTitle === 'string' ? candidate.snippetTitle : undefined,
        collectionId: typeof candidate.collectionId === 'string' ? candidate.collectionId : undefined,
        sourceApp: typeof candidate.sourceApp === 'string' ? candidate.sourceApp : 'Imported',
        sourceExe: typeof candidate.sourceExe === 'string' ? candidate.sourceExe : 'velt.exe',
        createdAt: typeof candidate.createdAt === 'number' ? candidate.createdAt : now,
        updatedAt: typeof candidate.updatedAt === 'number' ? candidate.updatedAt : now,
      });
      importedCount += 1;
    }

    if (additions.length > 0) {
      this.items = [...additions, ...this.items].sort((a, b) => b.updatedAt - a.updatedAt);
      this.enforceCap();
      void this.storage.saveHistory(this.items);
      this.onChange(this.getItems());
    }

    return importedCount;
  }

  softDelete(id: string): ClipboardItem[] {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return this.getSummaryItems();

    const [removed] = this.items.splice(idx, 1);
    const existingPending = this.pendingDeletes.get(id);
    if (existingPending) {
      clearTimeout(existingPending.timer);
    }

    const timer = setTimeout(() => {
      void this.commitDelete(id);
    }, 5500);

    this.pendingDeletes.set(id, { item: removed, timer });
    void this.storage.saveHistory(this.items);
    const summaries = this.getSummaryItems();
    this.onChange(summaries);
    return summaries;
  }

  restoreDeleted(id: string): ClipboardItem[] {
    const pending = this.pendingDeletes.get(id);
    if (!pending) return this.getSummaryItems();

    clearTimeout(pending.timer);
    this.pendingDeletes.delete(id);

    if (!this.items.some((i) => i.id === pending.item.id)) {
      this.items = [pending.item, ...this.items].sort((a, b) => b.updatedAt - a.updatedAt);
      this.enforceCap();
      void this.storage.saveHistory(this.items);
      const summaries = this.getSummaryItems();
      this.onChange(summaries);
      return summaries;
    }
    return this.getSummaryItems();
  }

  async commitDelete(id: string): Promise<void> {
    const pending = this.pendingDeletes.get(id);
    if (!pending) return;

    clearTimeout(pending.timer);
    this.pendingDeletes.delete(id);

    const pendingItems = Array.from(this.pendingDeletes.values()).map((p) => p.item);
    await this.storage.deleteAssetIfUnreferenced(pending.item.assetFile, this.items, pendingItems);
  }

  clearUnpinned(): ClipboardItem[] {
    const removed = this.items.filter((item) => !item.pinned && !item.isSnippet);
    this.items = this.items.filter((item) => item.pinned || item.isSnippet);
    void this.storage.saveHistory(this.items);
    const summaries = this.getSummaryItems();
    this.onChange(summaries);

    const pendingItems = Array.from(this.pendingDeletes.values()).map((p) => p.item);
    for (const item of removed) {
      void this.storage.deleteAssetIfUnreferenced(item.assetFile, this.items, pendingItems);
    }
    return summaries;
  }

  private purgeExpiredSensitiveItems(): void {
    const now = Date.now();
    const expired = this.items.filter(
      (item) => typeof item.expiresAt === 'number' && item.expiresAt <= now
    );
    if (expired.length === 0) return;

    const expiredIds = new Set(expired.map((item) => item.id));
    this.items = this.items.filter((item) => !expiredIds.has(item.id));
    void this.storage.saveHistory(this.items);
    this.onChange(this.getSummaryItems());
  }

  purgeAutoExpiredItems(): void {
    if (this.autoExpireHours <= 0) return;
    const cutoff = Date.now() - this.autoExpireHours * 3600_000;
    const expired = this.items.filter(
      (item) => !item.pinned && !item.isSnippet && item.updatedAt < cutoff
    );
    if (expired.length === 0) return;

    const expiredIds = new Set(expired.map((item) => item.id));
    this.items = this.items.filter((item) => !expiredIds.has(item.id));
    void this.storage.saveHistory(this.items);
    this.onChange(this.getSummaryItems());

    const pendingItems = Array.from(this.pendingDeletes.values()).map((p) => p.item);
    for (const item of expired) {
      void this.storage.deleteAssetIfUnreferenced(item.assetFile, this.items, pendingItems);
    }
  }

  private isExcludedExe(sourceExe: string): boolean {
    if (!sourceExe) return false;
    return this.excludedSet.has(sourceExe.trim().toLowerCase());
  }

  private bumpItemToTop(id: string): void {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return;
    const now = Date.now();
    const bumped: ClipboardItem = { ...this.items[idx], updatedAt: now };
    const next = this.items.filter((item) => item.id !== id);
    next.unshift(bumped);
    this.items = next;
    void this.storage.saveHistory(this.items);
    this.onChange(this.getSummaryItems());
  }

  private scheduleNextPoll(): void {
    this.pollTimer = setTimeout(() => {
      void this.pollOnce().finally(() => {
        if (this.pollTimer !== null) {
          this.scheduleNextPoll();
        }
      });
    }, 500);
  }

  private async pollOnce(): Promise<void> {
    if (this.paused || this.pollInFlight) return;
    this.pollInFlight = true;

    try {
      // 1. Check Explorer CF_HDROP paths
      if (clipboard.has('CF_HDROP')) {
        const buf = clipboard.readBuffer('CF_HDROP');
        const paths = parseCfHdrop(buf);
        if (paths.length > 0) {
          const hash = sha256(`files:${paths.join('\0')}`);
          if (hash !== this.lastObservedHash) {
            this.lastObservedHash = hash;
            const winInfo = getActiveWindowInfo();
            if (this.isExcludedExe(winInfo.sourceExe)) return;

            const files = await inspectFileEntries(paths);
            const first = files[0]?.name ?? 'Files';
            const previewText =
              files.length === 1 ? files[0].path : `${first} (+${files.length - 1} more)`;
            this.upsertCapturedItem({
              type: 'files',
              category: 'Files',
              contentHash: hash,
              previewText,
              files,
              sourceApp: winInfo.sourceApp,
              sourceExe: winInfo.sourceExe,
            });
          }
          return;
        }
      }

      // 2. Check Image formats
      const formats = clipboard.availableFormats();
      if (formats.some((fmt) => fmt.startsWith('image/'))) {
        const img = clipboard.readImage();
        if (!img.isEmpty()) {
          const pngBuffer = img.toPNG();
          const hash = sha256(Buffer.concat([Buffer.from('image:'), pngBuffer]));
          if (hash !== this.lastObservedHash) {
            this.lastObservedHash = hash;
            const winInfo = getActiveWindowInfo();
            if (this.isExcludedExe(winInfo.sourceExe)) return;

            const size = img.getSize();
            const assetFile = await this.storage.saveImageAsset(hash, pngBuffer);
            this.upsertCapturedItem({
              type: 'image',
              category: 'Images',
              contentHash: hash,
              previewText: `Image ${size.width}×${size.height} (${formatBytes(pngBuffer.length)})`,
              assetFile,
              imageWidth: size.width,
              imageHeight: size.height,
              imageBytes: pngBuffer.length,
              sourceApp: winInfo.sourceApp,
              sourceExe: winInfo.sourceExe,
            });
          }
          return;
        }
      }

      // 3. Check Plain Text
      const text = clipboard.readText();
      if (text && text.trim().length > 0) {
        const hash = sha256(`text:${text}`);
        if (hash !== this.lastObservedHash) {
          this.lastObservedHash = hash;
          const winInfo = getActiveWindowInfo();
          if (this.isExcludedExe(winInfo.sourceExe)) return;

          const classified = classifyText(text);
          const sensitivity = detectSensitiveContent(text);
          const now = Date.now();
          this.upsertCapturedItem({
            type: classified.type,
            category: classified.category,
            contentHash: hash,
            text,
            previewText: classified.previewText,
            colorHex: classified.colorHex,
            languageHint: classified.languageHint,
            charCount: classified.charCount,
            lineCount: classified.lineCount,
            sensitive: sensitivity.sensitive || undefined,
            sensitiveKind: sensitivity.kind,
            expiresAt: sensitivity.sensitive ? now + SENSITIVE_TTL_MS : undefined,
            sourceApp: winInfo.sourceApp,
            sourceExe: winInfo.sourceExe,
          });
        }
      }
    } catch (err) {
      console.error('[clipboard] Poll error:', err);
    } finally {
      this.pollInFlight = false;
    }
  }

  private upsertCapturedItem(
    payload: Omit<ClipboardItem, 'id' | 'pinned' | 'createdAt' | 'updatedAt'>,
    notifyCaptured = true
  ): ClipboardItem {
    const now = Date.now();
    const existingIdx = this.items.findIndex((i) => i.contentHash === payload.contentHash);
    let resultItem: ClipboardItem;

    if (existingIdx !== -1) {
      const existing = this.items[existingIdx];
      resultItem = {
        ...existing,
        ...payload,
        id: existing.id,
        pinned: existing.pinned,
        isSnippet: existing.isSnippet,
        snippetTitle: existing.snippetTitle,
        collectionId: existing.collectionId,
        ocrText: existing.ocrText,
        createdAt: existing.createdAt,
        updatedAt: now,
      };
      const next = this.items.filter((i) => i.id !== existing.id);
      next.unshift(resultItem);
      this.items = next;
    } else {
      resultItem = {
        ...payload,
        id: crypto.randomUUID(),
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      this.items = [resultItem, ...this.items];
    }

    this.enforceCap();
    void this.storage.saveHistory(this.items);
    this.onChange(this.getSummaryItems());
    if (notifyCaptured && this.onCaptured) {
      this.onCaptured(resultItem);
    }
    return resultItem;
  }

  private enforceCap(): boolean {
    const protectedItems: ClipboardItem[] = [];
    const unpinned: ClipboardItem[] = [];
    for (const item of this.items) {
      if (item.pinned || item.isSnippet) protectedItems.push(item);
      else unpinned.push(item);
    }

    if (unpinned.length <= this.historyCap) {
      return false;
    }

    const keptUnpinned = unpinned.slice(0, this.historyCap);
    const evicted = unpinned.slice(this.historyCap);
    this.items = [...protectedItems, ...keptUnpinned].sort((a, b) => b.updatedAt - a.updatedAt);

    const pendingItems = Array.from(this.pendingDeletes.values()).map((p) => p.item);
    for (const item of evicted) {
      void this.storage.deleteAssetIfUnreferenced(item.assetFile, this.items, pendingItems);
    }
    return true;
  }
}

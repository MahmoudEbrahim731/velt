import type { SensitiveKind } from './privacy';

export const CLIPBOARD_CATEGORIES = [
  'All',
  'Pinned',
  'Links',
  'Code',
  'Images',
  'Files',
  'Colors',
  'Snippets',
] as const;

export type ClipboardCategory = (typeof CLIPBOARD_CATEGORIES)[number];

export type ItemCategory = Exclude<ClipboardCategory, 'All' | 'Pinned'>;

export type ItemType = 'link' | 'code' | 'image' | 'files' | 'color' | 'text';

export interface FileEntry {
  path: string;
  name: string;
  isDirectory: boolean;
  sizeBytes?: number;
}

export interface CollectionTag {
  id: string;
  name: string;
  color: string;
}

export interface ClipboardItem {
  id: string;
  type: ItemType;
  category: ItemCategory;
  contentHash: string;
  text?: string;
  previewText: string;
  assetFile?: string;
  imageWidth?: number;
  imageHeight?: number;
  imageBytes?: number;
  files?: FileEntry[];
  colorHex?: string;
  languageHint?: string;
  sourceApp: string;
  sourceExe: string;
  pinned: boolean;
  isSnippet?: boolean;
  snippetTitle?: string;
  collectionId?: string;
  ocrText?: string;
  sensitive?: boolean;
  sensitiveKind?: SensitiveKind;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
  charCount?: number;
  lineCount?: number;
  hasFullText?: boolean;
  hasFullOcrText?: boolean;
}

export type ThemeMode = 'dark' | 'light';
export type GuideLanguage = 'en' | 'ar';
export type WindowPositionMode = 'center' | 'cursor';
export type ExportFormat =
  | 'png'
  | 'jpg'
  | 'webp'
  | 'pdf'
  | 'txt'
  | 'xlsx'
  | 'csv'
  | 'md'
  | 'json'
  | 'code';

export interface FloatingPosition {
  x: number;
  y: number;
}

export interface GlobalShortcutConfig {
  toggleWindow: string;
  toggleFloating: string;
  togglePause: string;
  convertClipboard: string;
  screenOcr: string;
  screenColorPicker: string;
  pasteQueueNext: string;
  cleanClipboard: string;
}

export type GlobalShortcutKey = keyof GlobalShortcutConfig;

export interface WindowSize {
  width: number;
  height: number;
}

export interface VeltSettings {
  theme: ThemeMode;
  historyCap: number;
  autoExpireHours: number;
  keepPinnedOnTop: boolean;
  alwaysPastePlainText: boolean;
  launchAtStartup: boolean;
  floatingEnabled: boolean;
  floatingPosition: FloatingPosition | null;
  windowSize: WindowSize;
  windowPinned: boolean;
  windowPositionMode: WindowPositionMode;
  guideLanguage: GuideLanguage;
  lastExportDir?: string;
  collections: CollectionTag[];
  onboardingDismissed: boolean;
  paused: boolean;
  excludedApps: string[];
  shortcuts: GlobalShortcutConfig;
}

export interface ShortcutStatus {
  key: GlobalShortcutKey;
  accelerator: string;
  label: string;
  registered: boolean;
}

export interface VeltAppState {
  paused: boolean;
  floatingVisible: boolean;
  windowPinned: boolean;
  shortcuts: ShortcutStatus[];
  totalItems: number;
  unpinnedCount: number;
  pinnedCount: number;
  pasteQueueIds: string[];
  queueMode: boolean;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning';
  actionLabel?: string;
  revealPath?: string;
}

export interface ExportResult {
  ok: boolean;
  filePath?: string;
  fileName?: string;
  ocrExtracted?: boolean;
  error?: string;
}

export type FloatingAction =
  | 'toggle-main'
  | 'screen-ocr'
  | 'convert-ar-en'
  | 'toggle-pause'
  | 'hide-button';

export interface SnippetSaveInput {
  id?: string;
  title: string;
  text: string;
  pinned?: boolean;
  collectionId?: string | null;
}

export interface BackupSummary {
  ok: boolean;
  filePath?: string;
  exportedCount?: number;
  importedCount?: number;
  error?: string;
}

export interface OcrResult {
  ok: boolean;
  text?: string;
  error?: string;
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  availableVersion?: string;
  progressPercent?: number;
  error?: string;
}

export interface VeltAPI {
  getHistory: (query?: string) => Promise<ClipboardItem[]>;
  getItemDetail: (id: string) => Promise<ClipboardItem | null>;
  getSettings: () => Promise<VeltSettings>;
  updateSettings: (partial: Partial<VeltSettings>) => Promise<VeltSettings>;
  getAppState: () => Promise<VeltAppState>;
  copyItem: (id: string) => Promise<{ ok: boolean; error?: string }>;
  pasteItem: (id: string) => Promise<{ ok: boolean; error?: string }>;
  pastePlainText: (id: string) => Promise<{ ok: boolean; error?: string }>;
  copyOnlyAndHide: (id: string) => Promise<{ ok: boolean; error?: string }>;
  copyRawText: (text: string, recordInHistory?: boolean) => Promise<{ ok: boolean; error?: string }>;
  togglePin: (id: string) => Promise<ClipboardItem[]>;
  assignCollection: (id: string, collectionId: string | null) => Promise<ClipboardItem[]>;
  createCollection: (name: string, color?: string) => Promise<VeltSettings>;
  updateItemText: (id: string, text: string) => Promise<ClipboardItem[]>;
  saveSnippet: (input: SnippetSaveInput) => Promise<ClipboardItem[]>;
  mergeItems: (ids: string[], separator: string) => Promise<{ items: ClipboardItem[]; mergedId?: string }>;
  saveImageAsPng: (id: string) => Promise<{ ok: boolean; filePath?: string; error?: string }>;
  exportItem: (id: string, format: ExportFormat) => Promise<ExportResult>;
  startDrag: (id: string) => void;
  addToPasteQueue: (ids: string[]) => Promise<string[]>;
  removeFromPasteQueue: (id: string) => Promise<string[]>;
  clearPasteQueue: () => Promise<string[]>;
  toggleQueueMode: () => Promise<boolean>;
  triggerScreenOcr: () => Promise<void>;
  triggerColorPicker: () => Promise<void>;
  runImageOcr: (id: string, preprocessedPngBytes: Uint8Array) => Promise<OcrResult>;
  scanImageQr: (id: string) => Promise<OcrResult>;
  exportBackup: () => Promise<BackupSummary>;
  importBackup: () => Promise<BackupSummary>;
  softDeleteItem: (id: string) => Promise<{ items: ClipboardItem[]; undoGraceMs: number }>;
  restoreDeletedItem: (id: string) => Promise<ClipboardItem[]>;
  commitDeleteItem: (id: string) => Promise<void>;
  clearUnpinned: () => Promise<ClipboardItem[]>;
  hideWindow: () => Promise<void>;
  minimizeWindow: () => Promise<void>;
  toggleWindowPinned: () => Promise<boolean>;
  toggleFloatingButton: () => Promise<boolean>;
  togglePaused: () => Promise<boolean>;
  openExternalUrl: (url: string) => Promise<boolean>;
  revealInExplorer: (targetPath: string) => Promise<boolean>;
  getAssetUrl: (assetFile: string) => string;
  getAssetThumbUrl: (assetFile: string) => string;
  getUpdateState: () => Promise<UpdateState>;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<{ ok: boolean; error?: string }>;
  quitAndInstallUpdate: () => Promise<void>;
  onHistoryUpdated: (cb: (items: ClipboardItem[]) => void) => () => void;
  onAppStateChanged: (cb: (state: VeltAppState) => void) => () => void;
  onSettingsUpdated: (cb: (settings: VeltSettings) => void) => () => void;
  onOpenSettings: (cb: () => void) => () => void;
  onOpenShortcuts: (cb: () => void) => () => void;
  onToast: (cb: (toast: ToastMessage) => void) => () => void;
  onWindowShown: (cb: () => void) => () => void;
  onWindowHidden: (cb: () => void) => () => void;
  onUpdateStatus: (cb: (state: UpdateState) => void) => () => void;
}

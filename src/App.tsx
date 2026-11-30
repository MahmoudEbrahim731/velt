import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  BookmarkPlus,
  Keyboard,
  Languages,
  Layers,
  ListOrdered,
  Minus,
  Moon,
  Pause,
  Pin,
  Pipette,
  Plus,
  Radio,
  ScanText,
  Search,
  Settings,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import veltLogo from '../build/icon-64.png';
import { convertArEnLayout } from '../shared/textIntelligence';
import {
  CLIPBOARD_CATEGORIES,
  type ClipboardCategory,
  type ClipboardItem,
  type ExportFormat,
  type ToastMessage,
  type UpdateState,
  type VeltAppState,
  type VeltSettings,
} from '../shared/types';
import { ClipboardRow } from './components/ClipboardRow';
import { GuideModal } from './components/GuideModal';
import { HorizontalScrollStrip } from './components/HorizontalScrollStrip';
import { OnboardingCard } from './components/OnboardingCard';
import { PreviewPane } from './components/PreviewPane';
import { ScratchpadModal } from './components/ScratchpadModal';
import { SettingsModal } from './components/SettingsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SnippetModal } from './components/SnippetModal';
import { Tooltip } from './components/Tooltip';

const ROW_HEIGHT = 52;
const ROW_GAP = 4;
const ROW_PITCH = ROW_HEIGHT + ROW_GAP;
const VIRTUAL_OVERSCAN = 6;

const DEFAULT_SETTINGS: VeltSettings = {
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
  collections: [
    { id: 'work', name: 'Work', color: '#4F6CC7' },
    { id: 'code', name: 'Code', color: '#10B981' },
    { id: 'replies', name: 'Replies', color: '#F59E0B' },
  ],
  onboardingDismissed: false,
  paused: false,
  excludedApps: ['KeePass.exe', 'Bitwarden.exe', '1Password.exe'],
  shortcuts: {
    toggleWindow: 'Alt+V',
    toggleFloating: 'Alt+B',
    togglePause: 'Alt+P',
    convertClipboard: 'Alt+L',
    screenOcr: 'Alt+X',
    screenColorPicker: 'Alt+C',
    pasteQueueNext: 'Alt+Q',
    cleanClipboard: '',
  },
};

const DEFAULT_STATE: VeltAppState = {
  paused: false,
  floatingVisible: false,
  windowPinned: false,
  shortcuts: [],
  totalItems: 0,
  unpinnedCount: 0,
  pinnedCount: 0,
  pasteQueueIds: [],
  queueMode: false,
};

interface UndoState {
  itemId: string;
  label: string;
  expiresAt: number;
}

interface SnippetDraftState {
  open: boolean;
  editingId?: string;
  title: string;
  text: string;
  pinned: boolean;
  collectionId?: string | null;
}

const MERGE_SEPARATORS = [
  { label: 'Newline', value: '\n' },
  { label: 'Blank line', value: '\n\n' },
  { label: 'Space', value: ' ' },
  { label: 'Comma', value: ', ' },
];

export default function App() {
  const [items, setItems] = useState<ClipboardItem[]>([]);
  const [settings, setSettings] = useState<VeltSettings>(DEFAULT_SETTINGS);
  const [appState, setAppState] = useState<VeltAppState>(DEFAULT_STATE);
  const [activeCategory, setActiveCategory] = useState<ClipboardCategory>('All');
  const [activeCollectionId, setActiveCollectionId] = useState<string>('all');
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredQuery = useDeferredValue(searchQuery);
  const searchQueryRefValue = deferredQuery;
  const [searchResults, setSearchResults] = useState<ClipboardItem[] | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<ClipboardItem | null>(null);
  const [isWindowVisible, setIsWindowVisible] = useState(true);
  const [listScrollTop, setListScrollTop] = useState(0);
  const [listViewportHeight, setListViewportHeight] = useState(420);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [mergeSeparator, setMergeSeparator] = useState('\n');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [snippetDraft, setSnippetDraft] = useState<SnippetDraftState>({
    open: false,
    title: '',
    text: '',
    pinned: true,
    collectionId: null,
  });
  const [editRequested, setEditRequested] = useState(false);
  const [actionsRequested, setActionsRequested] = useState(false);
  const [saveAsRequested, setSaveAsRequested] = useState(false);
  const [closeActionsSignal, setCloseActionsSignal] = useState(0);
  const [closeSaveAsSignal, setCloseSaveAsSignal] = useState(0);
  const [isActionsOpen, setIsActionsOpen] = useState(false);
  const [isSaveAsOpen, setIsSaveAsOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [isPreviewEditing, setIsPreviewEditing] = useState(false);
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    currentVersion: '1.2.0',
  });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const collectionCancelledRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#121214' : '#F7F8FA');
    }
  }, [settings.theme]);

  useEffect(() => {
    if (!isWindowVisible) return;
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [isWindowVisible]);

  const showStatusToast = useCallback(
    (
      message: string,
      tone: ToastMessage['tone'] = 'info',
      options?: { actionLabel?: string; revealPath?: string }
    ) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({
        id: String(Date.now()),
        message,
        tone,
        actionLabel: options?.actionLabel,
        revealPath: options?.revealPath,
      });
      toastTimerRef.current = setTimeout(
        () => {
          setToast(null);
        },
        options?.revealPath ? 5000 : 2800
      );
    },
    []
  );

  useEffect(() => {
    let mounted = true;

    void Promise.all([
      window.velt.getHistory(),
      window.velt.getSettings(),
      window.velt.getAppState(),
      window.velt.getUpdateState(),
    ]).then(([initialItems, initialSettings, initialState, initialUpdate]) => {
      if (!mounted) return;
      setItems(initialItems);
      setSettings(initialSettings);
      setAppState(initialState);
      setUpdateState(initialUpdate);
      if (initialItems.length > 0) {
        setSelectedId((prev) => prev ?? initialItems[0].id);
      }
    });

    const unsubHistory = window.velt.onHistoryUpdated((nextItems) => {
      setItems(nextItems);
      setCheckedIds((prev) => prev.filter((id) => nextItems.some((item) => item.id === id)));
    });
    const unsubState = window.velt.onAppStateChanged((nextState) => {
      setAppState(nextState);
    });
    const unsubSettings = window.velt.onSettingsUpdated((nextSettings) => {
      setSettings(nextSettings);
    });
    const unsubOpenSettings = window.velt.onOpenSettings(() => {
      setShortcutsOpen(false);
      setScratchpadOpen(false);
      setGuideOpen(false);
      setSettingsOpen(true);
    });
    const unsubOpenShortcuts = window.velt.onOpenShortcuts(() => {
      setSettingsOpen(false);
      setScratchpadOpen(false);
      setGuideOpen(false);
      setShortcutsOpen(true);
    });
    const unsubToast = window.velt.onToast((incoming) => {
      showStatusToast(incoming.message, incoming.tone);
    });
    const unsubWindowShown = window.velt.onWindowShown(() => {
      setIsWindowVisible(true);
      setNowMs(Date.now());
      searchInputRef.current?.focus();
    });
    const unsubWindowHidden = window.velt.onWindowHidden(() => {
      setIsWindowVisible(false);
      setCloseActionsSignal((prev) => prev + 1);
      setCloseSaveAsSignal((prev) => prev + 1);
    });
    const unsubUpdate = window.velt.onUpdateStatus((nextUpdate) => {
      setUpdateState(nextUpdate);
    });

    return () => {
      mounted = false;
      unsubHistory();
      unsubState();
      unsubSettings();
      unsubOpenSettings();
      unsubOpenShortcuts();
      unsubToast();
      unsubWindowShown();
      unsubWindowHidden();
      unsubUpdate();
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (copyFeedbackTimerRef.current) clearTimeout(copyFeedbackTimerRef.current);
    };
  }, [showStatusToast]);

  useEffect(() => {
    const q = searchQueryRefValue.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    let cancelled = false;
    void window.velt.getHistory(q).then((matched) => {
      if (!cancelled) {
        setSearchResults(matched);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [searchQueryRefValue, items]);

  useEffect(() => {
    setListScrollTop(0);
    if (listContainerRef.current) {
      listContainerRef.current.scrollTop = 0;
    }
  }, [activeCategory, activeCollectionId, deferredQuery]);

  useEffect(() => {
    const el = listContainerRef.current;
    if (!el) return;
    const updateSize = () => setListViewportHeight(el.clientHeight || 420);
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (activeCategory !== 'Pinned' && activeCategory !== 'Snippets') {
      setActiveCollectionId('all');
      setCreatingCollection(false);
    }
  }, [activeCategory]);

  const collectionsById = useMemo(() => {
    const map = new Map<string, (typeof settings.collections)[number]>();
    for (const col of settings.collections) {
      map.set(col.id, col);
    }
    return map;
  }, [settings.collections]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ClipboardCategory, number> = {
      All: items.length,
      Pinned: 0,
      Links: 0,
      Code: 0,
      Images: 0,
      Files: 0,
      Colors: 0,
      Snippets: 0,
    };
    for (const item of items) {
      if (item.pinned) counts.Pinned += 1;
      counts[item.category] += 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const sourceItems = searchResults ?? items;
    const matched = sourceItems.filter((item) => {
      if (activeCategory === 'Pinned' && !item.pinned) return false;
      if (activeCategory !== 'All' && activeCategory !== 'Pinned' && item.category !== activeCategory) {
        return false;
      }
      if (
        (activeCategory === 'Pinned' || activeCategory === 'Snippets') &&
        activeCollectionId !== 'all' &&
        item.collectionId !== activeCollectionId
      ) {
        return false;
      }
      return true;
    });

    if (!settings.keepPinnedOnTop) return matched;
    const pinnedGroup: ClipboardItem[] = [];
    const unpinnedGroup: ClipboardItem[] = [];
    for (const item of matched) {
      if (item.pinned) pinnedGroup.push(item);
      else unpinnedGroup.push(item);
    }
    return [...pinnedGroup, ...unpinnedGroup];
  }, [items, searchResults, activeCategory, activeCollectionId, settings.keepPinnedOnTop]);

  const startIdx = Math.max(0, Math.floor(listScrollTop / ROW_PITCH) - VIRTUAL_OVERSCAN);
  const endIdx = Math.min(
    filteredItems.length,
    Math.ceil((listScrollTop + listViewportHeight) / ROW_PITCH) + VIRTUAL_OVERSCAN
  );
  const visibleItems = useMemo(
    () => filteredItems.slice(startIdx, endIdx),
    [filteredItems, startIdx, endIdx]
  );

  useEffect(() => {
    if (filteredItems.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !filteredItems.some((item) => item.id === selectedId)) {
      setSelectedId(filteredItems[0].id);
    }
  }, [filteredItems, selectedId]);

  const selectedItem = useMemo(
    () => filteredItems.find((item) => item.id === selectedId) ?? null,
    [filteredItems, selectedId]
  );

  useEffect(() => {
    if (!selectedItem) {
      setSelectedDetail(null);
      return;
    }
    if (!selectedItem.hasFullText && !selectedItem.hasFullOcrText) {
      setSelectedDetail(selectedItem);
      return;
    }
    let cancelled = false;
    void window.velt.getItemDetail(selectedItem.id).then((detail) => {
      if (!cancelled) {
        setSelectedDetail(detail ?? selectedItem);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedItem]);

  const previewItem =
    selectedDetail && selectedItem && selectedDetail.id === selectedItem.id
      ? selectedDetail
      : selectedItem;

  useEffect(() => {
    const el = listContainerRef.current;
    if (!selectedId || !el) return;
    const idx = filteredItems.findIndex((item) => item.id === selectedId);
    if (idx === -1) return;
    const itemTop = idx * ROW_PITCH;
    const itemBottom = itemTop + ROW_HEIGHT;
    const padTop = 8;
    if (itemTop < el.scrollTop) {
      el.scrollTop = itemTop;
    } else if (itemBottom + padTop > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(0, itemBottom + padTop - el.clientHeight);
    }
  }, [selectedId, filteredItems]);

  const handleListScroll = useCallback(() => {
    const el = listContainerRef.current;
    if (!el) return;
    setListScrollTop(el.scrollTop);
  }, []);

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds]);
  const queueIndexById = useMemo(() => {
    const map = new Map<string, number>();
    appState.pasteQueueIds.forEach((id, idx) => map.set(id, idx + 1));
    return map;
  }, [appState.pasteQueueIds]);

  const checkedTextCount = useMemo(() => {
    let count = 0;
    for (const id of checkedIds) {
      const found = items.find((i) => i.id === id);
      if (found && (typeof found.text === 'string' || found.hasFullText)) count += 1;
    }
    return count;
  }, [checkedIds, items]);

  const handleToggleCheck = useCallback((id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id]
    );
  }, []);

  const handleRowSelect = useCallback(
    (id: string, isCtrlClick: boolean) => {
      if (isCtrlClick) {
        handleToggleCheck(id);
      }
      setSelectedId(id);
    },
    [handleToggleCheck]
  );

  const handleMergeChecked = useCallback(async () => {
    if (checkedTextCount < 2) return;
    const res = await window.velt.mergeItems(checkedIds, mergeSeparator);
    setItems(res.items);
    setCheckedIds([]);
    if (res.mergedId) {
      setSelectedId(res.mergedId);
    }
    showStatusToast(`Merged ${checkedTextCount} text items & copied`, 'success');
  }, [checkedIds, checkedTextCount, mergeSeparator, showStatusToast]);

  const handleQueueChecked = useCallback(async () => {
    if (checkedIds.length === 0) return;
    await window.velt.addToPasteQueue(checkedIds);
    setCheckedIds([]);
    showStatusToast(`Added ${checkedIds.length} item(s) to Paste Queue`, 'success');
  }, [checkedIds, showStatusToast]);

  const handleToggleQueueItem = useCallback(
    async (id: string, currentlyQueued: boolean) => {
      if (currentlyQueued) {
        await window.velt.removeFromPasteQueue(id);
        showStatusToast('Removed from Paste Queue', 'info');
      } else {
        await window.velt.addToPasteQueue([id]);
        showStatusToast('Added to Paste Queue', 'success');
      }
    },
    [showStatusToast]
  );

  const handlePasteItem = useCallback(
    async (id: string) => {
      const res = await window.velt.pasteItem(id);
      if (res.ok) {
        setCopiedId(id);
        setSelectedId(id);
        if (copyFeedbackTimerRef.current) clearTimeout(copyFeedbackTimerRef.current);
        copyFeedbackTimerRef.current = setTimeout(() => setCopiedId(null), 1000);
      } else {
        showStatusToast(res.error ?? 'Could not paste item', 'warning');
      }
    },
    [showStatusToast]
  );

  const handlePastePlainText = useCallback(
    async (id: string) => {
      const res = await window.velt.pastePlainText(id);
      if (res.ok) {
        setCopiedId(id);
        setSelectedId(id);
        if (copyFeedbackTimerRef.current) clearTimeout(copyFeedbackTimerRef.current);
        copyFeedbackTimerRef.current = setTimeout(() => setCopiedId(null), 1000);
      } else {
        showStatusToast(res.error ?? 'Could not paste plain text', 'warning');
      }
    },
    [showStatusToast]
  );

  const handleCopyRawText = useCallback(
    async (text: string, recordInHistory = false) => {
      const res = await window.velt.copyRawText(text, recordInHistory);
      if (res.ok) {
        showStatusToast('Copied to clipboard', 'success');
      } else {
        showStatusToast(res.error ?? 'Failed to copy text', 'warning');
      }
    },
    [showStatusToast]
  );

  const handleTogglePin = useCallback(
    async (id: string) => {
      const wasPinned = items.find((i) => i.id === id)?.pinned;
      const next = await window.velt.togglePin(id);
      setItems(next);
      showStatusToast(wasPinned ? 'Unpinned item' : 'Pinned item', 'info');
    },
    [items, showStatusToast]
  );

  const handleAssignCollection = useCallback(
    async (id: string, collectionId: string | null) => {
      const next = await window.velt.assignCollection(id, collectionId);
      setItems(next);
      showStatusToast(collectionId ? 'Assigned to collection' : 'Removed from collection', 'info');
    },
    [showStatusToast]
  );

  const handleCreateCollection = useCallback(async () => {
    if (collectionCancelledRef.current) {
      collectionCancelledRef.current = false;
      setCreatingCollection(false);
      setNewCollectionName('');
      return;
    }
    const trimmed = newCollectionName.trim();
    if (!trimmed) {
      setCreatingCollection(false);
      return;
    }
    const updated = await window.velt.createCollection(trimmed);
    setSettings(updated);
    setNewCollectionName('');
    setCreatingCollection(false);
    showStatusToast(`Created collection "${trimmed}"`, 'success');
  }, [newCollectionName, showStatusToast]);

  const handleUpdateItemText = useCallback(async (id: string, nextText: string) => {
    const next = await window.velt.updateItemText(id, nextText);
    setItems(next);
  }, []);

  const handleSaveSnippet = useCallback(
    async (payload: {
      id?: string;
      title: string;
      text: string;
      pinned: boolean;
      collectionId?: string | null;
    }) => {
      const next = await window.velt.saveSnippet(payload);
      setItems(next);
      setSnippetDraft((prev) => ({ ...prev, open: false }));
      showStatusToast(payload.id ? 'Snippet updated' : 'Snippet saved', 'success');
    },
    [showStatusToast]
  );

  const handleExportItem = useCallback(
    async (id: string, format: ExportFormat) => {
      setExportingFormat(format);
      try {
        const res = await window.velt.exportItem(id, format);
        if (res.ok && res.filePath) {
          showStatusToast(`Saved as ${res.fileName ?? 'file'}`, 'success', {
            actionLabel: 'Open Folder',
            revealPath: res.filePath,
          });
        } else if (res.error) {
          showStatusToast(res.error, 'warning');
        }
      } finally {
        setExportingFormat(null);
      }
    },
    [showStatusToast]
  );

  const handleExportBackup = useCallback(async () => {
    const res = await window.velt.exportBackup();
    if (res.ok) {
      showStatusToast(`Exported ${res.exportedCount ?? 0} pinned & snippet items`, 'success');
    } else if (res.error) {
      showStatusToast(res.error, 'warning');
    }
  }, [showStatusToast]);

  const handleImportBackup = useCallback(async () => {
    const res = await window.velt.importBackup();
    if (res.ok) {
      const [latest, latestSettings] = await Promise.all([
        window.velt.getHistory(),
        window.velt.getSettings(),
      ]);
      setItems(latest);
      setSettings(latestSettings);
      showStatusToast(
        `Backup restored (${res.importedCount ?? 0} new items)`,
        'success'
      );
    } else if (res.error) {
      showStatusToast(res.error, 'warning');
    }
  }, [showStatusToast]);

  const handleDeleteItem = useCallback(
    async (id: string) => {
      const target = items.find((i) => i.id === id);
      if (!target) return;

      if (undoState && undoState.itemId !== id) {
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        await window.velt.commitDeleteItem(undoState.itemId);
      }

      const currentIdx = filteredItems.findIndex((i) => i.id === id);
      const nextFallback =
        filteredItems[currentIdx + 1]?.id ?? filteredItems[currentIdx - 1]?.id ?? null;

      const { items: updated, undoGraceMs } = await window.velt.softDeleteItem(id);
      setItems(updated);
      setSelectedId(nextFallback);

      const label = target.snippetTitle || target.previewText.slice(0, 32) || target.category;
      const graceMs = undoGraceMs || 4000;
      setUndoState({
        itemId: id,
        label,
        expiresAt: Date.now() + graceMs,
      });

      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      undoTimerRef.current = setTimeout(() => {
        setUndoState(null);
        void window.velt.commitDeleteItem(id);
      }, graceMs);
    },
    [items, filteredItems, undoState]
  );

  const handleUndoDelete = useCallback(async () => {
    if (!undoState) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const restoredId = undoState.itemId;
    setUndoState(null);
    const updated = await window.velt.restoreDeletedItem(restoredId);
    setItems(updated);
    setSelectedId(restoredId);
    showStatusToast('Item restored', 'success');
  }, [undoState, showStatusToast]);

  const handleUpdateSettings = useCallback(async (partial: Partial<VeltSettings>) => {
    const next = await window.velt.updateSettings(partial);
    setSettings(next);
  }, []);

  const handleToggleTheme = useCallback(() => {
    void handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  }, [handleUpdateSettings, settings.theme]);

  const handleClearUnpinned = useCallback(async () => {
    const next = await window.velt.clearUnpinned();
    setItems(next);
    showStatusToast('Cleared all except pinned & snippets', 'info');
  }, [showStatusToast]);

  const handleOpenUrl = useCallback(
    async (url: string) => {
      const ok = await window.velt.openExternalUrl(url);
      if (!ok) showStatusToast('Blocked unsafe or invalid URL', 'warning');
    },
    [showStatusToast]
  );

  const handleRevealPath = useCallback(
    async (targetPath: string) => {
      const ok = await window.velt.revealInExplorer(targetPath);
      if (!ok) showStatusToast('Path could not be opened in Explorer', 'warning');
    },
    [showStatusToast]
  );

  const anyModalOpen =
    shortcutsOpen || settingsOpen || scratchpadOpen || guideOpen || snippetDraft.open;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      const activeEl = document.activeElement;
      const isRecordingShortcut =
        activeEl instanceof HTMLElement &&
        activeEl.getAttribute('data-shortcut-recorder') === 'true';
      if (isRecordingShortcut) {
        return;
      }

      const isTypingInInput =
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement;

      if (e.key === 'Escape') {
        if (isPreviewEditing) return;
        e.preventDefault();
        if (snippetDraft.open) {
          setSnippetDraft((prev) => ({ ...prev, open: false }));
          return;
        }
        if (guideOpen) {
          setGuideOpen(false);
          return;
        }
        if (scratchpadOpen) {
          setScratchpadOpen(false);
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (isSaveAsOpen) {
          setCloseSaveAsSignal((n) => n + 1);
          return;
        }
        if (isActionsOpen) {
          setCloseActionsSignal((n) => n + 1);
          return;
        }
        if (creatingCollection) {
          collectionCancelledRef.current = true;
          setCreatingCollection(false);
          setNewCollectionName('');
          return;
        }
        if (checkedIds.length > 0) {
          setCheckedIds([]);
          return;
        }
        if (searchQuery.length > 0) {
          setSearchQuery('');
          return;
        }
        void window.velt.hideWindow();
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        setCloseActionsSignal((n) => n + 1);
        setCloseSaveAsSignal((n) => n + 1);
        setSettingsOpen(false);
        setScratchpadOpen(false);
        setShortcutsOpen(false);
        setSnippetDraft((prev) => ({ ...prev, open: false }));
        setGuideOpen((prev) => !prev);
        return;
      }

      if ((isCtrlOrCmd && e.key === '/') || (!isCtrlOrCmd && !isTypingInInput && e.key === '?')) {
        e.preventDefault();
        setCloseActionsSignal((n) => n + 1);
        setCloseSaveAsSignal((n) => n + 1);
        setSettingsOpen(false);
        setScratchpadOpen(false);
        setGuideOpen(false);
        setSnippetDraft((prev) => ({ ...prev, open: false }));
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (isCtrlOrCmd && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleToggleTheme();
        return;
      }

      if (isCtrlOrCmd && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setCloseActionsSignal((n) => n + 1);
        setCloseSaveAsSignal((n) => n + 1);
        setSettingsOpen(false);
        setShortcutsOpen(false);
        setGuideOpen(false);
        setSnippetDraft((prev) => ({ ...prev, open: false }));
        setScratchpadOpen((prev) => !prev);
        return;
      }

      if (isCtrlOrCmd && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCloseActionsSignal((n) => n + 1);
        setCloseSaveAsSignal((n) => n + 1);
        setShortcutsOpen(false);
        setSettingsOpen(false);
        setScratchpadOpen(false);
        setGuideOpen(false);
        setSnippetDraft((prev) => ({ ...prev, open: false }));
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (isCtrlOrCmd && e.key.toLowerCase() === 'z' && undoState && !isPreviewEditing && !anyModalOpen) {
        e.preventDefault();
        void handleUndoDelete();
        return;
      }

      if (anyModalOpen || isPreviewEditing) {
        return;
      }

      if (isCtrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 's') {
        if (selectedItem) {
          e.preventDefault();
          setSaveAsRequested(true);
        }
        return;
      }

      // Ctrl+Enter opens unified Actions popover for selected item
      if (isCtrlOrCmd && e.key === 'Enter') {
        if (selectedItem) {
          e.preventDefault();
          setActionsRequested(true);
        }
        return;
      }

      if (isCtrlOrCmd && e.key.toLowerCase() === 'e') {
        if (previewItem && typeof previewItem.text === 'string') {
          e.preventDefault();
          setEditRequested(true);
        }
        return;
      }

      if (isCtrlOrCmd && e.key.toLowerCase() === 'l') {
        if (previewItem && typeof previewItem.text === 'string') {
          e.preventDefault();
          const { converted, appliedDirection } = convertArEnLayout(previewItem.text, 'auto');
          void handleUpdateItemText(previewItem.id, converted);
          void handleCopyRawText(converted, false);
          showStatusToast(
            appliedDirection === 'en-to-ar'
              ? 'Converted EN → AR & copied'
              : 'Converted AR → EN & copied',
            'success'
          );
        }
        return;
      }

      if (isCtrlOrCmd && e.key.toLowerCase() === 'o') {
        if (previewItem?.type === 'link' && previewItem.text) {
          e.preventDefault();
          void handleOpenUrl(previewItem.text.trim());
        }
        return;
      }

      if (isCtrlOrCmd && e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        const target = filteredItems[idx];
        if (target) {
          e.preventDefault();
          void handlePasteItem(target.id);
        }
        return;
      }

      if (isCtrlOrCmd && e.key.toLowerCase() === 'p') {
        if (selectedItem) {
          e.preventDefault();
          void handleTogglePin(selectedItem.id);
        }
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (filteredItems.length === 0) return;
        e.preventDefault();
        const curIdx = filteredItems.findIndex((item) => item.id === selectedId);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          curIdx === -1
            ? 0
            : (curIdx + delta + filteredItems.length) % filteredItems.length;
        setSelectedId(filteredItems[nextIdx].id);
        return;
      }

      if (e.key === 'Enter' && !isCtrlOrCmd) {
        if (isTypingInInput && activeEl !== searchInputRef.current) {
          return;
        }
        if (
          activeEl instanceof HTMLButtonElement &&
          !activeEl.hasAttribute('data-item-id')
        ) {
          return;
        }
        if (selectedItem) {
          e.preventDefault();
          const usePlain = settings.alwaysPastePlainText ? !e.shiftKey : e.shiftKey;
          if (usePlain) {
            void handlePastePlainText(selectedItem.id);
          } else {
            void handlePasteItem(selectedItem.id);
          }
        }
        return;
      }

      if (e.key === 'Delete') {
        if (isTypingInInput && activeEl !== searchInputRef.current) {
          return;
        }
        const editingNonEmptySearch =
          activeEl === searchInputRef.current && searchQuery.length > 0;
        if (!editingNonEmptySearch && selectedItem) {
          e.preventDefault();
          void handleDeleteItem(selectedItem.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    filteredItems,
    selectedId,
    selectedItem,
    previewItem,
    searchQuery,
    checkedIds.length,
    shortcutsOpen,
    settingsOpen,
    scratchpadOpen,
    guideOpen,
    snippetDraft.open,
    anyModalOpen,
    isActionsOpen,
    isSaveAsOpen,
    creatingCollection,
    isPreviewEditing,
    undoState,
    handlePasteItem,
    handlePastePlainText,
    handleCopyRawText,
    handleUpdateItemText,
    handleOpenUrl,
    handleTogglePin,
    handleDeleteItem,
    handleUndoDelete,
    handleToggleTheme,
    settings.alwaysPastePlainText,
    showStatusToast,
  ]);

  const showCollectionsBar = activeCategory === 'Pinned' || activeCategory === 'Snippets';

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden border border-[#E4E6EB] bg-[#F7F8FA] text-[#111827] dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#ECECEF]">
      {/* Frameless Draggable Title Bar */}
      <header className="drag-region flex h-10 shrink-0 items-center justify-between border-b border-[#E4E6EB] px-3 dark:border-[#2A2A2E]">
        <div className="flex items-center gap-2">
          <img
            src={veltLogo}
            alt="Velt"
            width={20}
            height={20}
            className="h-5 w-5 rounded-md object-contain"
          />
          <span className="text-[13px] font-semibold tracking-tight text-[#111827] dark:text-[#ECECEF]">
            Velt
          </span>
          <span className="rounded-full bg-[#E4E6EB]/80 px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-[#6B7280] dark:bg-[#1A1A1E] dark:text-[#8E8E93]">
            {appState.unpinnedCount}/{settings.historyCap}
          </span>
          {appState.paused ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-medium text-amber-600 dark:text-amber-400">
              <Pause className="h-2.5 w-2.5" aria-hidden="true" />
              Incognito
            </span>
          ) : null}
          {appState.pasteQueueIds.length > 0 || appState.queueMode ? (
            <span className="no-drag inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-emerald-700 dark:text-emerald-300">
              <ListOrdered className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Queue: {appState.pasteQueueIds.length}</span>
              {appState.pasteQueueIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void window.velt.clearPasteQueue()}
                  aria-label="Clear paste queue"
                  className="ml-0.5 rounded-full hover:text-rose-500"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              ) : null}
            </span>
          ) : null}
        </div>

        <div className="no-drag flex items-center gap-1">
          <Tooltip label="Screen Region OCR & QR" shortcut={settings.shortcuts.screenOcr}>
            <button
              type="button"
              onClick={() => void window.velt.triggerScreenOcr()}
              aria-label="Capture screen region for OCR or QR"
              className="velt-motion rounded-md p-1.5 text-[#6B7280] hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]"
            >
              <ScanText className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Tooltip label="Screen Color Picker" shortcut={settings.shortcuts.screenColorPicker}>
            <button
              type="button"
              onClick={() => void window.velt.triggerColorPicker()}
              aria-label="Pick a color from screen"
              className="velt-motion rounded-md p-1.5 text-[#6B7280] hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]"
            >
              <Pipette className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Tooltip
            label={appState.queueMode ? 'Queue Mode On (auto-queues copies)' : 'Enable Queue Mode'}
            shortcut={settings.shortcuts.pasteQueueNext}
          >
            <button
              type="button"
              onClick={() => void window.velt.toggleQueueMode()}
              aria-label="Toggle automatic paste queue mode"
              aria-pressed={appState.queueMode}
              className={`velt-motion rounded-md p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] ${
                appState.queueMode
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-[#6B7280] hover:bg-white hover:text-[#111827] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]'
              }`}
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Tooltip label="AR ↔ EN Scratchpad" shortcut="Ctrl+Shift+S">
            <button
              type="button"
              onClick={() => setScratchpadOpen(true)}
              aria-label="Open AR/EN live scratchpad"
              className="velt-motion rounded-md p-1.5 text-[#6B7280] hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]"
            >
              <Languages className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <div className="mx-1 h-3.5 w-px bg-[#111827]/15 dark:bg-white/15" aria-hidden="true" />

          <Tooltip
            label={settings.theme === 'dark' ? 'Light mode' : 'Dark mode'}
            shortcut="Ctrl+D"
          >
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle color theme"
              className="velt-motion rounded-md p-1.5 text-[#6B7280] hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </Tooltip>

          <Tooltip label="Toggle floating button" shortcut={settings.shortcuts.toggleFloating}>
            <button
              type="button"
              onClick={() => void window.velt.toggleFloatingButton()}
              aria-label="Toggle floating quick-launch button"
              aria-pressed={appState.floatingVisible}
              className={`velt-motion rounded-md p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] ${
                appState.floatingVisible
                  ? 'bg-[#4F6CC7]/[0.15] text-[#435EB5] dark:text-[#7A93E6]'
                  : 'text-[#6B7280] hover:bg-white hover:text-[#111827] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Tooltip label="How to Use Velt" shortcut="F1">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="How to use Velt guide"
              className={`velt-motion rounded-md p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] ${
                guideOpen
                  ? 'bg-[#4F6CC7]/[0.15] text-[#435EB5] dark:text-[#7A93E6]'
                  : 'text-[#6B7280] hover:bg-white hover:text-[#111827] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Tooltip label="Settings">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              className="velt-motion rounded-md p-1.5 text-[#6B7280] hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <div className="mx-1 h-4 w-px bg-[#E4E6EB] dark:bg-[#2A2A2E]" aria-hidden="true" />

          <Tooltip
            label={
              appState.windowPinned
                ? 'Unpin Window — Auto-hide on blur'
                : 'Pin Window — Keep above other apps'
            }
            align="right"
          >
            <button
              type="button"
              onClick={() => void window.velt.toggleWindowPinned()}
              aria-label="Pin window above other apps"
              aria-pressed={appState.windowPinned}
              className={`velt-motion rounded-md p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] ${
                appState.windowPinned
                  ? 'bg-[#4F6CC7]/[0.15] text-[#435EB5] dark:text-[#7A93E6]'
                  : 'text-[#6B7280] hover:bg-white hover:text-[#111827] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]'
              }`}
            >
              <Pin className={`h-3.5 w-3.5 ${appState.windowPinned ? 'fill-current' : ''}`} />
            </button>
          </Tooltip>

          <Tooltip label="Minimize">
            <button
              type="button"
              onClick={() => void window.velt.minimizeWindow()}
              aria-label="Minimize window"
              className="velt-motion rounded-md p-1.5 text-[#6B7280] hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Tooltip label="Hide to tray" shortcut="Esc" align="right">
            <button
              type="button"
              onClick={() => void window.velt.hideWindow()}
              aria-label="Hide window to system tray"
              className="velt-motion rounded-md p-1.5 text-[#6B7280] hover:bg-rose-500/15 hover:text-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-[#8E8E93] dark:hover:text-rose-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>
      </header>

      {/* First-Run Dismissible Onboarding Card */}
      {!settings.onboardingDismissed ? (
        <OnboardingCard
          onDismiss={() => void handleUpdateSettings({ onboardingDismissed: true })}
        />
      ) : null}

      {/* Main Split-Pane Workspace (44% List / 56% Preview) */}
      <main className="flex min-h-0 flex-1">
        {/* Left Pane: 44% */}
        <section
          aria-label="Clipboard history list"
          className="relative flex w-[44%] min-w-0 flex-col border-r border-[#E4E6EB] dark:border-[#2A2A2E]"
        >
          {/* Search Bar & Category Pills */}
          <div className="border-b border-[#E4E6EB] p-2.5 dark:border-[#2A2A2E]">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#8E8E93]"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                name="clipboard-search"
                aria-label="Search clipboard history"
                autoComplete="off"
                spellCheck={false}
                dir="auto"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search text, apps (chrome, vscode)… "
                className="w-full rounded-lg border border-[#E4E6EB] bg-white py-1.5 pl-8 pr-14 text-xs text-[#111827] placeholder:text-[#8E8E93] focus-visible:border-[#4F6CC7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7]/25 dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 rounded px-1 py-0.5 text-[10px] font-medium text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827] dark:text-[#8E8E93] dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]"
                >
                  Clear
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] text-[#8E8E93] dark:border-[#2A2A2E] dark:bg-[#121214]"
                >
                  Ctrl+K
                </kbd>
              )}
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              <HorizontalScrollStrip
                role="tablist"
                ariaLabel="Clipboard categories"
                activeKey={activeCategory}
                className="flex-1"
                contentClassName="gap-1 pb-0.5"
              >
                {CLIPBOARD_CATEGORIES.map((category) => {
                  const count = categoryCounts[category];
                  const isActive = activeCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      data-scroll-active={isActive ? 'true' : undefined}
                      onClick={() => setActiveCategory(category)}
                      className={`velt-motion inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] ${
                        isActive
                          ? 'bg-[#4F6CC7] text-white'
                          : 'bg-white text-[#6B7280] hover:bg-[#E4E6EB]/60 hover:text-[#111827] dark:bg-[#1A1A1E] dark:text-[#8E8E93] dark:hover:text-[#ECECEF]'
                      }`}
                    >
                      <span>{category}</span>
                      {count > 0 ? (
                        <span
                          className={`text-[9.5px] tabular-nums ${
                            isActive ? 'text-white/80' : 'text-[#8E8E93]'
                          }`}
                        >
                          {count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </HorizontalScrollStrip>

              {activeCategory === 'Colors' ? (
                <Tooltip label="Pick color from screen" shortcut={settings.shortcuts.screenColorPicker} align="right">
                  <button
                    type="button"
                    onClick={() => void window.velt.triggerColorPicker()}
                    aria-label="Pick color from screen"
                    className="velt-motion inline-flex shrink-0 items-center gap-1 rounded-md bg-[#4F6CC7] px-2 py-0.5 text-[10.5px] font-medium text-white hover:bg-[#435EB5]"
                  >
                    <Pipette className="h-3 w-3" />
                    <span>Pick</span>
                  </button>
                </Tooltip>
              ) : null}

              {activeCategory === 'Snippets' ? (
                <Tooltip label="Create new snippet" align="right">
                  <button
                    type="button"
                    onClick={() =>
                      setSnippetDraft({
                        open: true,
                        title: '',
                        text: '',
                        pinned: true,
                        collectionId: activeCollectionId !== 'all' ? activeCollectionId : null,
                      })
                    }
                    aria-label="New snippet"
                    className="velt-motion inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[#4F6CC7] px-2 py-0.5 text-[10.5px] font-medium text-white hover:bg-[#435EB5]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>New</span>
                  </button>
                </Tooltip>
              ) : null}
            </div>

            {/* Pinned & Snippets Collection Filter Strip */}
            {showCollectionsBar ? (
              <HorizontalScrollStrip
                ariaLabel="Collections filter"
                activeKey={activeCollectionId}
                className="mt-1.5 pt-1"
                contentClassName="gap-1"
              >
                <button
                  type="button"
                  data-scroll-active={activeCollectionId === 'all' ? 'true' : undefined}
                  onClick={() => setActiveCollectionId('all')}
                  className={`velt-motion shrink-0 rounded-md px-2 py-0.5 text-[10px] font-medium ${
                    activeCollectionId === 'all'
                      ? 'bg-[#4F6CC7]/[0.15] text-[#435EB5] dark:text-[#7A93E6]'
                      : 'text-[#6B7280] hover:text-[#111827] dark:text-[#8E8E93] dark:hover:text-[#ECECEF]'
                  }`}
                >
                  All Tags
                </button>
                {settings.collections.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    data-scroll-active={activeCollectionId === col.id ? 'true' : undefined}
                    onClick={() => setActiveCollectionId(col.id)}
                    className={`velt-motion inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium ${
                      activeCollectionId === col.id
                        ? 'bg-[#4F6CC7]/[0.15] text-[#435EB5] dark:text-[#7A93E6]'
                        : 'text-[#6B7280] hover:text-[#111827] dark:text-[#8E8E93] dark:hover:text-[#ECECEF]'
                    }`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: col.color }}
                    />
                    <span>{col.name}</span>
                  </button>
                ))}
                {!creatingCollection ? (
                  <button
                    type="button"
                    onClick={() => {
                      collectionCancelledRef.current = false;
                      setCreatingCollection(true);
                    }}
                    className="shrink-0 rounded-md border border-dashed border-[#E4E6EB] px-1.5 py-0.5 text-[10px] text-[#6B7280] hover:border-[#4F6CC7]/60 hover:text-[#4F6CC7] dark:border-[#2A2A2E] dark:text-[#8E8E93]"
                  >
                    + New Collection
                  </button>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleCreateCollection();
                    }}
                    className="inline-flex shrink-0 items-center gap-1"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={newCollectionName}
                      onChange={(e) => setNewCollectionName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleCreateCollection();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          collectionCancelledRef.current = true;
                          setCreatingCollection(false);
                          setNewCollectionName('');
                        }
                      }}
                      onBlur={() => void handleCreateCollection()}
                      placeholder="Name…"
                      aria-label="New collection name"
                      className="w-20 rounded border border-[#4F6CC7] bg-white px-1.5 py-0.5 text-[10px] text-[#111827] focus:outline-none dark:bg-[#121214] dark:text-[#ECECEF]"
                    />
                  </form>
                )}
              </HorizontalScrollStrip>
            ) : null}
          </div>

          {/* Scrollable Item List (Initial 40-item batch + progressive scroll) */}
          <div
            ref={listContainerRef}
            onScroll={handleListScroll}
            className="velt-scroll min-h-0 flex-1 space-y-1 overflow-y-auto p-2"
          >
            {visibleItems.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <p className="text-xs font-medium text-[#111827] dark:text-[#ECECEF]">
                  {searchQuery || activeCategory !== 'All'
                    ? 'No matching clipboard items'
                    : 'Your clipboard history is empty'}
                </p>
                <p className="mt-1 text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                  {activeCategory === 'Snippets'
                    ? 'Create a reusable snippet with {date} or {time} placeholders.'
                    : searchQuery || activeCategory !== 'All'
                      ? 'Try clearing your search or switching back to All.'
                      : 'Copy anything on Windows and it will appear here automatically.'}
                </p>
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void window.velt.triggerScreenOcr()}
                    className="velt-motion inline-flex items-center gap-1 rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50"
                  >
                    <ScanText className="h-3 w-3 text-[#4F6CC7]" />
                    <span>Capture OCR ({settings.shortcuts.screenOcr || 'Alt+X'})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSnippetDraft({
                        open: true,
                        title: '',
                        text: '',
                        pinned: true,
                        collectionId: null,
                      })
                    }
                    className="velt-motion inline-flex items-center gap-1 rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50"
                  >
                    <BookmarkPlus className="h-3 w-3 text-[#4F6CC7]" />
                    <span>+ New Snippet</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="relative w-full"
                style={{ height: Math.max(0, filteredItems.length * ROW_PITCH - ROW_GAP) }}
              >
                <div
                  className="absolute left-0 right-0 top-0 space-y-1"
                  style={{ transform: `translateY(${startIdx * ROW_PITCH}px)` }}
                >
                  {visibleItems.map((item, offset) => {
                    const idx = startIdx + offset;
                    const qLower = deferredQuery.trim().toLowerCase();
                    const ocrMatched = Boolean(
                      qLower &&
                        (item.hasFullOcrText ||
                          (item.ocrText && item.ocrText.toLowerCase().includes(qLower))) &&
                        !item.previewText.toLowerCase().includes(qLower)
                    );
                    return (
                      <ClipboardRow
                        key={item.id}
                        item={item}
                        selected={item.id === selectedId}
                        checked={checkedSet.has(item.id)}
                        multiSelectActive={checkedIds.length > 0}
                        quickIndex={idx < 9 ? idx + 1 : undefined}
                        queuePosition={queueIndexById.get(item.id)}
                        collection={item.collectionId ? collectionsById.get(item.collectionId) : undefined}
                        ocrMatched={ocrMatched}
                        searchQuery={deferredQuery}
                        nowMs={nowMs}
                        onSelect={handleRowSelect}
                        onToggleCheck={handleToggleCheck}
                        onTogglePin={(id) => void handleTogglePin(id)}
                        onDoubleClick={(id) =>
                          void (settings.alwaysPastePlainText
                            ? handlePastePlainText(id)
                            : handlePasteItem(id))
                        }
                        onDelete={(id) => void handleDeleteItem(id)}
                        onStartDrag={(id) => window.velt.startDrag(id)}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Multi-Select Merge & Queue Bar */}
          {checkedIds.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#4F6CC7]/30 bg-[#4F6CC7]/[0.08] px-2.5 py-2 text-[11px]">
              <div className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[#4F6CC7]" />
                <span className="font-semibold tabular-nums text-[#111827] dark:text-[#ECECEF]">
                  {checkedIds.length} selected
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleQueueChecked()}
                  className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 font-medium text-white hover:bg-emerald-500"
                >
                  <ListOrdered className="h-3 w-3" />
                  <span>+ Queue</span>
                </button>
                {checkedTextCount >= 2 ? (
                  <>
                    <select
                      aria-label="Merge separator"
                      value={mergeSeparator}
                      onChange={(e) => setMergeSeparator(e.target.value)}
                      className="rounded border border-[#E4E6EB] bg-white px-1.5 py-0.5 text-[10.5px] text-[#111827] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
                    >
                      {MERGE_SEPARATORS.map((sep) => (
                        <option key={sep.label} value={sep.value}>
                          {sep.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleMergeChecked()}
                      className="rounded bg-[#4F6CC7] px-2 py-1 font-medium text-white hover:bg-[#435EB5]"
                    >
                      Merge
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => setCheckedIds([])}
                  aria-label="Clear selection"
                  className="rounded p-1 text-[#6B7280] hover:bg-white hover:text-[#111827] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          ) : null}
        </section>

        {/* Right Pane: 56% */}
        <section aria-label="Clipboard item preview" className="w-[56%] min-w-0">
          <PreviewPane
            item={previewItem}
            copiedId={copiedId}
            isQueued={previewItem ? queueIndexById.has(previewItem.id) : false}
            collections={settings.collections}
            nowMs={nowMs}
            editingRequested={editRequested}
            actionsRequested={actionsRequested}
            saveAsRequested={saveAsRequested}
            closeActionsSignal={closeActionsSignal}
            closeSaveAsSignal={closeSaveAsSignal}
            exportingFormat={exportingFormat}
            onEditingHandled={() => setEditRequested(false)}
            onActionsHandled={() => setActionsRequested(false)}
            onSaveAsHandled={() => setSaveAsRequested(false)}
            onEditingStateChange={setIsPreviewEditing}
            onActionsStateChange={setIsActionsOpen}
            onSaveAsStateChange={setIsSaveAsOpen}
            onExportItem={(id, format) => void handleExportItem(id, format)}
            onPasteItem={(id) => void handlePasteItem(id)}
            onPastePlainText={(id) => void handlePastePlainText(id)}
            onCopyRawText={(txt, recordInHistory = false) =>
              void handleCopyRawText(txt, recordInHistory)
            }
            onUpdateItemText={(id, nextText) => void handleUpdateItemText(id, nextText)}
            onSaveAsSnippet={(item) =>
              setSnippetDraft({
                open: true,
                editingId: item.isSnippet ? item.id : undefined,
                title: item.snippetTitle ?? item.previewText.slice(0, 36),
                text: item.text ?? '',
                pinned: item.isSnippet ? item.pinned : true,
                collectionId: item.collectionId ?? null,
              })
            }
            onStartDrag={(id) => window.velt.startDrag(id)}
            onAssignCollection={(id, collectionId) => void handleAssignCollection(id, collectionId)}
            onToggleQueueItem={(id, queued) => void handleToggleQueueItem(id, queued)}
            onTogglePin={(id) => void handleTogglePin(id)}
            onDelete={(id) => void handleDeleteItem(id)}
            onOpenUrl={(url) => void handleOpenUrl(url)}
            onRevealPath={(targetPath) => void handleRevealPath(targetPath)}
            onTriggerOcr={() => void window.velt.triggerScreenOcr()}
            onCreateSnippet={() =>
              setSnippetDraft({
                open: true,
                title: '',
                text: '',
                pinned: true,
                collectionId: null,
              })
            }
            onNotify={showStatusToast}
          />
        </section>
      </main>

      {/* Quiet Dynamic Bottom Shortcut Bar */}
      <footer className="flex h-8 shrink-0 items-center justify-between border-t border-[#E4E6EB] bg-white px-3 text-[11px] text-[#6B7280] dark:border-[#2A2A2E] dark:bg-[#161619] dark:text-[#8E8E93]">
        <div className="flex items-center gap-3 overflow-hidden">
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <kbd className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1 py-0.5 font-mono text-[10px] leading-none dark:border-white/[0.08] dark:bg-[#1A1A1E]">
              ↑↓
            </kbd>
            Nav
          </span>
          {selectedItem ? (
            <>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <kbd className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1 py-0.5 font-mono text-[10px] leading-none dark:border-white/[0.08] dark:bg-[#1A1A1E]">
                  Enter
                </kbd>
                Paste
              </span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <kbd className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1 py-0.5 font-mono text-[10px] leading-none dark:border-white/[0.08] dark:bg-[#1A1A1E]">
                  Ctrl+Enter
                </kbd>
                Actions
              </span>
            </>
          ) : null}
          <span className="hidden items-center gap-1 whitespace-nowrap sm:inline-flex">
            <kbd className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1 py-0.5 font-mono text-[10px] leading-none dark:border-white/[0.08] dark:bg-[#1A1A1E]">
              F1
            </kbd>
            Guide
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Tooltip
            label={appState.paused ? 'Resume watching clipboard' : 'Pause / Incognito mode'}
            shortcut={settings.shortcuts.togglePause}
            position="top"
            align="right"
          >
            <button
              type="button"
              onClick={() => void window.velt.togglePaused()}
              className={`velt-motion inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] ${
                appState.paused
                  ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  appState.paused ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              <span>{appState.paused ? 'Paused' : 'Active'}</span>
            </button>
          </Tooltip>

          <Tooltip label="Keyboard shortcuts" shortcut="Ctrl+/" position="top" align="right">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label="Open keyboard shortcuts cheat sheet"
              className="velt-motion inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E] dark:hover:text-[#ECECEF]"
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span className="font-mono text-[10px]">?</span>
            </button>
          </Tooltip>
        </div>
      </footer>

      {/* 4s Undo Toast & Status Toasts */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-10 right-4 z-40 flex flex-col items-end gap-2"
      >
        {undoState ? (
          <div className="velt-pop-in pointer-events-auto flex items-center gap-2.5 rounded-xl border border-[#E4E6EB] bg-white px-3 py-2 text-xs shadow-xl dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">
            <span className="max-w-[190px] truncate text-[#111827] dark:text-[#ECECEF]">
              Deleted “{undoState.label}”
            </span>
            <button
              type="button"
              onClick={() => void handleUndoDelete()}
              className="inline-flex items-center gap-1 rounded-md bg-[#4F6CC7] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#435EB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7]"
            >
              <Undo2 className="h-3 w-3" />
              <span>Undo (Ctrl+Z)</span>
            </button>
          </div>
        ) : null}

        {toast ? (
          <div
            className={`velt-pop-in pointer-events-auto flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-xs font-medium shadow-lg ${
              toast.tone === 'warning'
                ? 'border-amber-500/40 bg-amber-50 text-amber-800 dark:bg-amber-950/90 dark:text-amber-200'
                : toast.tone === 'success'
                  ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-200'
                  : 'border-[#E4E6EB] bg-white text-[#111827] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]'
            }`}
          >
            <span>{toast.message}</span>
            {toast.revealPath ? (
              <button
                type="button"
                onClick={() => void handleRevealPath(toast.revealPath!)}
                className="rounded bg-[#4F6CC7] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#435EB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7]"
              >
                {toast.actionLabel ?? 'Open Folder'}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Modals */}
      <GuideModal
        open={guideOpen}
        language={settings.guideLanguage}
        shortcuts={settings.shortcuts}
        onChangeLanguage={(lang) => void handleUpdateSettings({ guideLanguage: lang })}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onClose={() => setGuideOpen(false)}
      />

      <ScratchpadModal
        open={scratchpadOpen}
        initialText={selectedItem?.text ?? ''}
        onClose={() => setScratchpadOpen(false)}
        onCopyOutput={(text) => {
          void handleCopyRawText(text, true);
          setScratchpadOpen(false);
        }}
        onSaveAsSnippet={(text) => {
          setScratchpadOpen(false);
          setSnippetDraft({
            open: true,
            title: text.slice(0, 36),
            text,
            pinned: true,
            collectionId: null,
          });
        }}
      />

      <SnippetModal
        open={snippetDraft.open}
        editingId={snippetDraft.editingId}
        initialTitle={snippetDraft.title}
        initialText={snippetDraft.text}
        initialPinned={snippetDraft.pinned}
        initialCollectionId={snippetDraft.collectionId}
        collections={settings.collections}
        onClose={() => setSnippetDraft((prev) => ({ ...prev, open: false }))}
        onSave={(payload) => void handleSaveSnippet(payload)}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        shortcuts={settings.shortcuts}
        onClose={() => setShortcutsOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        shortcuts={appState.shortcuts}
        updateState={updateState}
        unpinnedCount={appState.unpinnedCount}
        pinnedCount={appState.pinnedCount}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={(partial) => void handleUpdateSettings(partial)}
        onClearUnpinned={() => void handleClearUnpinned()}
        onExportBackup={() => void handleExportBackup()}
        onImportBackup={() => void handleImportBackup()}
        onCheckForUpdates={() => void window.velt.checkForUpdates()}
        onDownloadUpdate={() => void window.velt.downloadUpdate()}
        onQuitAndInstallUpdate={() => void window.velt.quitAndInstallUpdate()}
      />
    </div>
  );
}

import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  Folder,
  FolderOpen,
  Languages,
  Pin,
  QrCode,
  RefreshCw,
  ScanText,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  cleanArabicText,
  cleanTrackingUrl,
  convertArEnLayout,
  convertNumerals,
  fixPdfLineBreaks,
  formatJsonText,
  resolveSnippetPlaceholders,
  stripInvisibleChars,
  toggleHexRgbColor,
  transformCase,
  type CaseTransformMode,
} from '../../shared/textIntelligence';
import type { ClipboardItem, CollectionTag, ExportFormat } from '../../shared/types';
import {
  countWords,
  formatBytes,
  formatRelativeTime,
  getRootFolderSummary,
  parseColorDetails,
} from '../utils/format';
import { preprocessImageUrlForOcr } from '../utils/imagePreprocess';
import { ActionsPopover } from './ActionsPopover';
import { SaveAsPopover } from './SaveAsPopover';
import { Tooltip } from './Tooltip';

const CodeBlock = lazy(() => import('./CodeBlock'));

interface PreviewPaneProps {
  item: ClipboardItem | null;
  copiedId: string | null;
  isQueued: boolean;
  collections: CollectionTag[];
  nowMs: number;
  editingRequested: boolean;
  actionsRequested: boolean;
  saveAsRequested: boolean;
  closeActionsSignal: number;
  closeSaveAsSignal: number;
  exportingFormat: ExportFormat | null;
  onEditingHandled: () => void;
  onActionsHandled: () => void;
  onSaveAsHandled: () => void;
  onEditingStateChange: (editing: boolean) => void;
  onActionsStateChange: (open: boolean) => void;
  onSaveAsStateChange: (open: boolean) => void;
  onExportItem: (id: string, format: ExportFormat) => void;
  onPasteItem: (id: string) => void;
  onPastePlainText: (id: string) => void;
  onCopyRawText: (text: string, recordInHistory?: boolean) => void;
  onUpdateItemText: (id: string, nextText: string) => void;
  onSaveAsSnippet: (item: ClipboardItem) => void;
  onStartDrag: (id: string) => void;
  onAssignCollection: (id: string, collectionId: string | null) => void;
  onToggleQueueItem: (id: string, isQueued: boolean) => void;
  onTogglePin: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenUrl: (url: string) => void;
  onRevealPath: (filePath: string) => void;
  onTriggerOcr: () => void;
  onCreateSnippet: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

export const PreviewPane = React.memo(function PreviewPane({
  item,
  copiedId,
  isQueued,
  collections,
  nowMs,
  editingRequested,
  actionsRequested,
  saveAsRequested,
  closeActionsSignal,
  closeSaveAsSignal,
  exportingFormat,
  onEditingHandled,
  onActionsHandled,
  onSaveAsHandled,
  onEditingStateChange,
  onActionsStateChange,
  onSaveAsStateChange,
  onExportItem,
  onPasteItem,
  onPastePlainText,
  onCopyRawText,
  onUpdateItemText,
  onSaveAsSnippet,
  onStartDrag,
  onAssignCollection,
  onToggleQueueItem,
  onTogglePin,
  onDelete,
  onOpenUrl,
  onRevealPath,
  onTriggerOcr,
  onCreateSnippet,
  onNotify,
}: PreviewPaneProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [actionsOpen, setActionsOpen] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [sensitiveRevealed, setSensitiveRevealed] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const actionsAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onActionsStateChange(actionsOpen);
  }, [actionsOpen, onActionsStateChange]);

  useEffect(() => {
    onSaveAsStateChange(saveAsOpen);
  }, [saveAsOpen, onSaveAsStateChange]);

  useEffect(() => {
    if (closeActionsSignal > 0) {
      setActionsOpen(false);
    }
  }, [closeActionsSignal]);

  useEffect(() => {
    if (closeSaveAsSignal > 0) {
      setSaveAsOpen(false);
    }
  }, [closeSaveAsSignal]);

  useEffect(() => {
    if (!actionsOpen && !saveAsOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (actionsAnchorRef.current && !actionsAnchorRef.current.contains(e.target as Node)) {
        setActionsOpen(false);
        setSaveAsOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [actionsOpen, saveAsOpen]);

  useEffect(() => {
    setIsEditing(false);
    setActionsOpen(false);
    setSaveAsOpen(false);
    setSensitiveRevealed(false);
    setOcrRunning(false);
    setDraftText(item?.text ?? '');
    onEditingStateChange(false);
  }, [item?.id, item?.text, onEditingStateChange]);

  useEffect(() => {
    if (editingRequested && item && typeof item.text === 'string') {
      setDraftText(item.text);
      setIsEditing(true);
      setActionsOpen(false);
      setSaveAsOpen(false);
      onEditingStateChange(true);
      onEditingHandled();
    } else if (editingRequested) {
      onEditingHandled();
    }
  }, [editingRequested, item, onEditingHandled, onEditingStateChange]);

  useEffect(() => {
    if (actionsRequested && item) {
      setSaveAsOpen(false);
      setActionsOpen((prev) => !prev);
      onActionsHandled();
    } else if (actionsRequested) {
      onActionsHandled();
    }
  }, [actionsRequested, item, onActionsHandled]);

  useEffect(() => {
    if (saveAsRequested && item) {
      setActionsOpen(false);
      setSaveAsOpen((prev) => !prev);
      onSaveAsHandled();
    } else if (saveAsRequested) {
      onSaveAsHandled();
    }
  }, [saveAsRequested, item, onSaveAsHandled]);

  useEffect(() => {
    if (!item?.expiresAt) return;
    const timer = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(timer);
  }, [item?.expiresAt]);

  if (!item) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8 text-center">
        <div className="max-w-xs rounded-xl border border-dashed border-[#E4E6EB] px-6 py-7 dark:border-[#2A2A2E]">
          <p className="text-sm font-medium text-[#111827] dark:text-[#ECECEF]">
            No clipboard item selected
          </p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#8E8E93]">
            Copy text, links, code, colors, screenshots, or Explorer files to inspect them here.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onTriggerOcr}
              className="velt-motion inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#111827] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50"
            >
              <ScanText className="h-3.5 w-3.5 text-[#4F6CC7]" />
              <span>Capture OCR (Alt+X)</span>
            </button>
            <button
              type="button"
              onClick={onCreateSnippet}
              className="velt-motion inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#111827] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-[#4F6CC7]" />
              <span>+ New Snippet</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isCopied = copiedId === item.id;
  const hasText = typeof item.text === 'string';
  const assignedCollection = item.collectionId
    ? collections.find((c) => c.id === item.collectionId)
    : undefined;
  const colorDetails = item.type === 'color' && item.colorHex ? parseColorDetails(item.colorHex) : null;
  const toggledHexRgb = item.type === 'color' && item.text ? toggleHexRgbColor(item.text) : null;

  let parsedUrl: URL | null = null;
  if (item.type === 'link' && item.text) {
    try {
      parsedUrl = new URL(item.text.trim());
    } catch {
      parsedUrl = null;
    }
  }

  const remainingSec =
    typeof item.expiresAt === 'number'
      ? Math.max(0, Math.ceil(item.expiresAt / 1000 - nowSec))
      : null;
  const remainingFormatted =
    remainingSec !== null
      ? `${Math.floor(remainingSec / 60)}m ${String(remainingSec % 60).padStart(2, '0')}s`
      : null;

  const commitEdit = () => {
    if (!item || !hasText) return;
    onUpdateItemText(item.id, draftText);
    setIsEditing(false);
    onEditingStateChange(false);
    onNotify('Updated item text', 'success');
  };

  const cancelEdit = () => {
    setDraftText(item.text ?? '');
    setIsEditing(false);
    onEditingStateChange(false);
  };

  const applyTransform = (nextText: string, label: string) => {
    onUpdateItemText(item.id, nextText);
    onNotify(label, 'success');
  };

  const handleArEnConvert = () => {
    if (!item.text) return;
    const { converted, appliedDirection } = convertArEnLayout(item.text, 'auto');
    onUpdateItemText(item.id, converted);
    onCopyRawText(converted);
    onNotify(
      appliedDirection === 'en-to-ar' ? 'Converted EN → AR & copied' : 'Converted AR → EN & copied',
      'success'
    );
  };

  const handleCleanUrl = () => {
    if (!item.text) return;
    try {
      const { cleanedUrl, removedCount } = cleanTrackingUrl(item.text);
      if (removedCount === 0) {
        onNotify('No tracking parameters found', 'info');
        return;
      }
      onUpdateItemText(item.id, cleanedUrl);
      onCopyRawText(cleanedUrl);
      onNotify(`Stripped ${removedCount} tracking param${removedCount === 1 ? '' : 's'}`, 'success');
    } catch {
      onNotify('Invalid URL', 'warning');
    }
  };

  const handleExtractImageOcr = async () => {
    if (!item.assetFile || ocrRunning) return;
    setOcrRunning(true);
    try {
      const url = window.velt.getAssetUrl(item.assetFile);
      const preprocessedBytes = await preprocessImageUrlForOcr(url);
      const res = await window.velt.runImageOcr(item.id, preprocessedBytes);
      if (res.ok && res.text) {
        onNotify(`Extracted ${res.text.length} chars & copied`, 'success');
      } else {
        onNotify(res.error ?? 'No text detected in image', 'warning');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'OCR failed', 'warning');
    } finally {
      setOcrRunning(false);
    }
  };

  const handleScanImageQr = async () => {
    const res = await window.velt.scanImageQr(item.id);
    if (res.ok && res.text) {
      onNotify('QR decoded & copied to clipboard', 'success');
    } else {
      onNotify(res.error ?? 'No QR code detected', 'warning');
    }
  };

  // Decluttered 2 primary contextual actions per item type + unified Actions (Ctrl+Enter)
  const renderPrimaryActions = () => {
    if (item.type === 'link' && item.text) {
      return (
        <>
          <Tooltip label="Clean tracking params" align="right">
            <button
              type="button"
              onClick={handleCleanUrl}
              className="velt-motion inline-flex items-center gap-1 rounded-md border border-[#E4E6EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50"
            >
              <Wand2 className="h-3 w-3 text-[#8E8E93]" />
              <span>Clean URL</span>
            </button>
          </Tooltip>
          <Tooltip label="Open in default browser" shortcut="Ctrl+O" align="right">
            <button
              type="button"
              onClick={() => onOpenUrl(item.text!.trim())}
              className="velt-motion inline-flex items-center gap-1 rounded-md bg-[#4F6CC7] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#435EB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7]"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Open URL</span>
            </button>
          </Tooltip>
        </>
      );
    }

    if (item.type === 'image') {
      return (
        <>
          <button
            type="button"
            onClick={() => void handleScanImageQr()}
            className="velt-motion inline-flex items-center gap-1 rounded-md border border-[#E4E6EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50"
          >
            <QrCode className="h-3 w-3 text-[#8E8E93]" />
            <span>Scan QR</span>
          </button>
          <button
            type="button"
            disabled={ocrRunning}
            onClick={() => void handleExtractImageOcr()}
            className="velt-motion inline-flex items-center gap-1 rounded-md bg-[#4F6CC7] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#435EB5] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7]"
          >
            <ScanText className="h-3 w-3" />
            <span>{ocrRunning ? 'Extracting…' : 'Extract Text'}</span>
          </button>
        </>
      );
    }

    if (item.type === 'files' && item.files && item.files.length > 0) {
      return (
        <>
          <button
            type="button"
            onClick={() => onRevealPath(item.files![0].path)}
            className="velt-motion inline-flex items-center gap-1 rounded-md border border-[#E4E6EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50"
          >
            <FolderOpen className="h-3 w-3 text-[#8E8E93]" />
            <span>Reveal</span>
          </button>
          <Tooltip label="Auto-Paste (Shift+Enter: Plain Text)" shortcut="Enter" align="right">
            <button
              type="button"
              onClick={() => onPasteItem(item.id)}
              className="velt-motion inline-flex items-center gap-1 rounded-md bg-[#4F6CC7] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#435EB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7]"
            >
              {isCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{isCopied ? 'Pasted' : 'Paste'}</span>
            </button>
          </Tooltip>
        </>
      );
    }

    if (item.type === 'color' && toggledHexRgb) {
      return (
        <>
          <button
            type="button"
            onClick={() => {
              onUpdateItemText(item.id, toggledHexRgb);
              onCopyRawText(toggledHexRgb);
              onNotify(`Converted to ${toggledHexRgb}`, 'success');
            }}
            className="velt-motion inline-flex items-center gap-1 rounded-md border border-[#E4E6EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50"
          >
            <RefreshCw className="h-3 w-3 text-[#8E8E93]" />
            <span>HEX ↔ RGB</span>
          </button>
          <Tooltip label="Auto-Paste (Shift+Enter: Plain Text)" shortcut="Enter" align="right">
            <button
              type="button"
              onClick={() => onPasteItem(item.id)}
              className="velt-motion inline-flex items-center gap-1 rounded-md bg-[#4F6CC7] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#435EB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7]"
            >
              {isCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{isCopied ? 'Pasted' : 'Paste'}</span>
            </button>
          </Tooltip>
        </>
      );
    }

    return (
      <>
        {hasText ? (
          <Tooltip label="Convert AR ↔ EN layout" shortcut="Ctrl+L" align="right">
            <button
              type="button"
              onClick={handleArEnConvert}
              className="velt-motion inline-flex items-center gap-1 rounded-md border border-[#E4E6EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50"
            >
              <Languages className="h-3 w-3 text-[#8E8E93]" />
              <span>AR ↔ EN</span>
            </button>
          </Tooltip>
        ) : null}
        <Tooltip label="Auto-Paste (Shift+Enter: Copy only)" shortcut="Enter" align="right">
          <button
            type="button"
            onClick={() => onPasteItem(item.id)}
            className="velt-motion inline-flex items-center gap-1 rounded-md bg-[#4F6CC7] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#435EB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7]"
          >
            {isCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{isCopied ? 'Pasted' : 'Paste'}</span>
          </button>
        </Tooltip>
      </>
    );
  };

  // Quiet single-line metadata footer per item type
  const renderFooterMetadata = () => {
    const rel = formatRelativeTime(item.updatedAt, nowMs);
    if (item.type === 'image') {
      return (
        <>
          <span>
            {item.imageWidth ?? '—'} × {item.imageHeight ?? '—'} px · {formatBytes(item.imageBytes)}
          </span>
          <span>
            {item.sourceApp} · {rel}
          </span>
        </>
      );
    }
    if (item.type === 'files' && item.files) {
      const root = getRootFolderSummary(item.files.map((f) => f.path));
      return (
        <>
          <span className="truncate">
            {item.files.length} item{item.files.length === 1 ? '' : 's'}
            {root ? ` · ${root}` : ''}
          </span>
          <span className="shrink-0">
            {item.sourceApp} · {rel}
          </span>
        </>
      );
    }
    const chars = item.charCount ?? item.text?.length ?? 0;
    const words = countWords(item.text);
    const lines = item.lineCount ?? 1;
    return (
      <>
        <span>
          {chars.toLocaleString()} chars · {words.toLocaleString()} words · {lines.toLocaleString()}{' '}
          line{lines === 1 ? '' : 's'}
        </span>
        <span className="shrink-0">
          {item.sourceApp} · {rel}
        </span>
      </>
    );
  };

  return (
    <div className="flex h-full flex-col">
      {/* Decluttered Preview Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E4E6EB] px-3.5 py-2 dark:border-[#2A2A2E]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[11px] font-medium text-[#6B7280] dark:text-[#8E8E93]">
            {item.isSnippet
              ? 'Snippet'
              : item.type === 'text'
                ? 'Text'
                : item.languageHint ?? item.category}
          </span>
          {assignedCollection ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#E4E6EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#111827] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: assignedCollection.color }}
              />
              <span>{assignedCollection.name}</span>
            </span>
          ) : null}
          {item.pinned ? (
            <Pin className="h-3 w-3 shrink-0 fill-amber-500 text-amber-500" aria-label="Pinned" />
          ) : null}
        </div>

        <div ref={actionsAnchorRef} className="relative flex shrink-0 items-center gap-1.5">
          {renderPrimaryActions()}

          <Tooltip label="Save As…" shortcut="Ctrl+S" align="right">
            <button
              type="button"
              disabled={Boolean(exportingFormat)}
              onClick={() => {
                setActionsOpen(false);
                setSaveAsOpen((prev) => !prev);
              }}
              aria-expanded={saveAsOpen}
              aria-label="Save item as file"
              className={`velt-motion inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] disabled:opacity-60 ${
                saveAsOpen
                  ? 'border-[#4F6CC7] bg-[#4F6CC7]/[0.12] text-[#435EB5] dark:text-[#7A93E6]'
                  : 'border-[#E4E6EB] bg-white text-[#111827] hover:bg-[#F7F8FA] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50'
              }`}
            >
              <Download className="h-3 w-3 text-[#8E8E93]" />
              <span>{exportingFormat ? 'Saving…' : 'Save As…'}</span>
            </button>
          </Tooltip>

          <Tooltip label="All item actions" shortcut="Ctrl+Enter" align="right">
            <button
              type="button"
              onClick={() => {
                setSaveAsOpen(false);
                setActionsOpen((prev) => !prev);
              }}
              aria-expanded={actionsOpen}
              aria-label="Open item actions menu"
              className={`velt-motion inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] ${
                actionsOpen
                  ? 'border-[#4F6CC7] bg-[#4F6CC7]/[0.12] text-[#435EB5] dark:text-[#7A93E6]'
                  : 'border-[#E4E6EB] bg-white text-[#111827] hover:bg-[#F7F8FA] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/50'
              }`}
            >
              <span>Actions</span>
              <ChevronDown className="h-3 w-3 text-[#8E8E93]" />
            </button>
          </Tooltip>

          <Tooltip label={item.pinned ? 'Unpin' : 'Pin'} shortcut="Ctrl+P" align="right">
            <button
              type="button"
              onClick={() => onTogglePin(item.id)}
              aria-label={item.pinned ? 'Unpin item' : 'Pin item'}
              aria-pressed={item.pinned}
              className={`velt-motion rounded-md p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                item.pinned
                  ? 'bg-amber-500/12 text-amber-500 hover:bg-amber-500/20'
                  : 'text-[#8E8E93] hover:bg-amber-500/12 hover:text-amber-500'
              }`}
            >
              <Pin className={`h-3.5 w-3.5 ${item.pinned ? 'fill-amber-500' : ''}`} />
            </button>
          </Tooltip>

          <Tooltip label="Delete" shortcut="Del" align="right">
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              aria-label="Delete item"
              className="velt-motion rounded-md p-1.5 text-[#8E8E93] hover:bg-rose-500/12 hover:text-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <SaveAsPopover
            open={saveAsOpen}
            item={item}
            busyFormat={exportingFormat}
            onClose={() => setSaveAsOpen(false)}
            onSelectFormat={(format) => onExportItem(item.id, format)}
          />

          <ActionsPopover
            open={actionsOpen}
            item={item}
            isQueued={isQueued}
            collections={collections}
            onClose={() => setActionsOpen(false)}
            onOpenSaveAs={() => {
              setActionsOpen(false);
              setSaveAsOpen(true);
            }}
            onPastePlainText={() => onPastePlainText(item.id)}
            onQuickEdit={() => {
              if (!hasText) return;
              setDraftText(item.text ?? '');
              setIsEditing(true);
              onEditingStateChange(true);
            }}
            onConvertArEn={handleArEnConvert}
            onConvertNumerals={() => {
              if (!item.text) return;
              const { converted, direction } = convertNumerals(item.text);
              applyTransform(
                converted,
                direction === 'ar-to-en' ? 'Converted numerals ٠-٩ → 0-9' : 'Converted numerals 0-9 → ٠-٩'
              );
            }}
            onStripInvisible={() => {
              if (!item.text) return;
              const cleaned = stripInvisibleChars(item.text);
              if (cleaned === item.text) {
                onNotify('No invisible characters found', 'info');
              } else {
                applyTransform(cleaned, 'Stripped invisible control characters');
              }
            }}
            onCleanArabic={() => applyTransform(cleanArabicText(item.text!), 'Cleaned Arabic text')}
            onFixPdfBreaks={() =>
              applyTransform(fixPdfLineBreaks(item.text!), 'Fixed PDF line breaks')
            }
            onFormatJson={() => {
              const formatted = formatJsonText(item.text!);
              if (formatted.ok) applyTransform(formatted.result, 'Formatted JSON');
              else onNotify(`JSON error: ${formatted.error}`, 'warning');
            }}
            onTransformCase={(mode: CaseTransformMode, label: string) =>
              applyTransform(transformCase(item.text!, mode), `Applied ${label}`)
            }
            onExtractSmartList={(label: string, matches: string[]) => {
              onCopyRawText(matches.join('\n'), true);
              onNotify(`Extracted ${matches.length} ${label} & saved to history`, 'success');
            }}
            onScanQr={() => void handleScanImageQr()}
            onRevealPath={() => item.files?.[0] && onRevealPath(item.files[0].path)}
            onSaveAsSnippet={() => onSaveAsSnippet(item)}
            onAssignCollection={(collectionId) => onAssignCollection(item.id, collectionId)}
            onToggleQueue={() => onToggleQueueItem(item.id, isQueued)}
            onTogglePin={() => onTogglePin(item.id)}
            onDelete={() => onDelete(item.id)}
          />
        </div>
      </div>

      {/* Sensitive Data Banner */}
      {item.sensitive ? (
        <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-[11.5px] text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>
              <strong>{item.sensitiveKind ?? 'Sensitive'}</strong> detected
              {remainingFormatted ? ` · auto-deletes in ${remainingFormatted}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSensitiveRevealed((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-white/80 px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-white dark:bg-[#121214] dark:text-amber-200 dark:hover:bg-[#1A1A1E]"
          >
            {sensitiveRevealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            <span>{sensitiveRevealed ? 'Hide' : 'Reveal'}</span>
          </button>
        </div>
      ) : null}

      {/* Snippet Placeholder Info */}
      {item.isSnippet && hasText ? (
        <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#4F6CC7]/30 bg-[#4F6CC7]/[0.08] px-3 py-1.5 text-[11px] text-[#111827] dark:text-[#ECECEF]">
          <div className="flex items-center gap-1.5 truncate">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#4F6CC7]" />
            <span className="truncate font-semibold">{item.snippetTitle || 'Snippet'}</span>
          </div>
          <span className="shrink-0 text-[10.5px] text-[#6B7280] dark:text-[#8E8E93]">
            Supports {'{date}'}, {'{time}'}, {'{clipboard}'}
          </span>
        </div>
      ) : null}

      {/* Preview Body */}
      <div className="velt-scroll min-h-0 flex-1 overflow-y-auto p-4">
        {isEditing && hasText ? (
          <div className="flex h-full flex-col gap-2.5">
            <textarea
              dir="auto"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  commitEdit();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  cancelEdit();
                }
              }}
              aria-label="Edit clipboard text"
              autoFocus
              className="velt-scroll min-h-[220px] flex-1 resize-none rounded-xl border border-[#4F6CC7]/60 bg-white p-3 font-mono text-xs leading-relaxed text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#4F6CC7]/30 dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
            />
            <div className="flex items-center justify-between text-[11px] text-[#8E8E93]">
              <span>Ctrl+Enter to save · Esc to cancel</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="rounded-md border border-[#E4E6EB] px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F7F8FA] dark:border-[#2A2A2E] dark:text-[#ECECEF] dark:hover:bg-[#1A1A1E]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={commitEdit}
                  className="rounded-md bg-[#4F6CC7] px-3 py-1 text-xs font-medium text-white hover:bg-[#435EB5]"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {!isEditing && item.type === 'image' && item.assetFile ? (
          <div className="flex h-full flex-col gap-2.5">
            <div
              draggable
              onDragStart={(e) => {
                e.preventDefault();
                onStartDrag(item.id);
              }}
              title="Drag image directly into another app"
              className="alpha-grid flex min-h-0 flex-1 cursor-grab items-center justify-center overflow-hidden rounded-xl border border-[#E4E6EB] p-3 active:cursor-grabbing dark:border-[#2A2A2E]"
            >
              <img
                src={window.velt.getAssetUrl(item.assetFile)}
                alt="Clipboard image preview"
                width={item.imageWidth}
                height={item.imageHeight}
                className="max-h-full max-w-full rounded border border-black/10 object-contain shadow-[0_8px_24px_rgba(0,0,0,0.22)] dark:border-white/10"
              />
            </div>
            {item.ocrText ? (
              <div className="rounded-xl border border-[#E4E6EB] bg-white p-3 text-xs dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold text-[#4F6CC7]">
                    Searchable OCR Text
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopyRawText(item.ocrText!, false)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827] dark:text-[#8E8E93] dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]"
                  >
                    <Copy className="h-3 w-3" />
                    <span>Copy OCR</span>
                  </button>
                </div>
                <p
                  dir="auto"
                  className="line-clamp-3 whitespace-pre-wrap break-words text-[11.5px] leading-relaxed text-[#111827] dark:text-[#ECECEF]"
                >
                  {item.ocrText}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        {!isEditing && item.type === 'color' && item.colorHex ? (
          <div className="flex flex-col gap-3">
            <div
              className="flex h-32 w-full items-end justify-between rounded-xl border border-black/10 p-4 shadow-inner dark:border-white/10"
              style={{ backgroundColor: item.colorHex }}
            >
              <span className="rounded-md bg-black/55 px-2.5 py-1 font-mono text-xs font-semibold text-white backdrop-blur-sm">
                {item.text?.trim()}
              </span>
              {colorDetails ? (
                <div className="flex gap-1.5 text-[11px] font-medium tabular-nums">
                  <span className="rounded bg-white/90 px-2 py-0.5 text-[#111827]">
                    vs White {colorDetails.contrastWhite}:1
                  </span>
                  <span className="rounded bg-[#121214]/90 px-2 py-0.5 text-[#ECECEF]">
                    vs Black {colorDetails.contrastBlack}:1
                  </span>
                </div>
              ) : null}
            </div>

            {colorDetails ? (
              <div className="grid grid-cols-1 gap-2">
                {[
                  { label: 'HEX', value: colorDetails.hex },
                  { label: 'RGB', value: colorDetails.rgbString },
                  { label: 'HSL', value: colorDetails.hslString },
                ].map((entry) => (
                  <button
                    key={entry.label}
                    type="button"
                    onClick={() => onCopyRawText(entry.value)}
                    className="velt-motion flex items-center justify-between rounded-lg border border-[#E4E6EB] bg-white px-3 py-2 text-left hover:border-[#4F6CC7]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E]"
                  >
                    <div>
                      <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#8E8E93]">
                        {entry.label}
                      </span>
                      <div className="font-mono text-xs font-medium text-[#111827] dark:text-[#ECECEF]">
                        {entry.value}
                      </div>
                    </div>
                    <Copy className="h-3.5 w-3.5 text-[#8E8E93]" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {!isEditing && item.type === 'link' && item.text ? (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl border border-[#E4E6EB] bg-white p-4 dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">
              <div className="text-xs font-medium text-[#6B7280] dark:text-[#8E8E93]">
                {parsedUrl ? parsedUrl.hostname : 'Web URL'}
              </div>
              <p
                dir="auto"
                className="mt-1 break-all font-mono text-xs leading-relaxed text-[#111827] dark:text-[#ECECEF]"
              >
                {item.text.trim()}
              </p>
            </div>

            {parsedUrl ? (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-[#E4E6EB] bg-white px-3 py-2 dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">
                  <div className="text-[11px] text-[#6B7280] dark:text-[#8E8E93]">Protocol</div>
                  <div className="mt-0.5 font-mono text-[#111827] dark:text-[#ECECEF]">
                    {parsedUrl.protocol.replace(':', '')}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E4E6EB] bg-white px-3 py-2 dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">
                  <div className="text-[11px] text-[#6B7280] dark:text-[#8E8E93]">Path</div>
                  <div className="mt-0.5 truncate font-mono text-[#111827] dark:text-[#ECECEF]">
                    {parsedUrl.pathname || '/'}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {!isEditing && item.type === 'files' && item.files ? (
          <div className="flex flex-col gap-2">
            {item.files.map((entry) => (
              <div
                key={entry.path}
                draggable
                onDragStart={(e) => {
                  e.preventDefault();
                  onStartDrag(item.id);
                }}
                title="Drag files directly into another app"
                className="flex cursor-grab items-center justify-between gap-3 rounded-lg border border-[#E4E6EB] bg-white px-3 py-2 active:cursor-grabbing dark:border-[#2A2A2E] dark:bg-[#1A1A1E]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {entry.isDirectory ? (
                    <Folder className="h-4 w-4 shrink-0 text-amber-500" />
                  ) : (
                    <File className="h-4 w-4 shrink-0 text-[#4F6CC7]" />
                  )}
                  <div className="min-w-0">
                    <div
                      dir="auto"
                      className="truncate text-xs font-medium text-[#111827] dark:text-[#ECECEF]"
                    >
                      {entry.name}
                    </div>
                    <div
                      dir="auto"
                      className="truncate font-mono text-[10.5px] text-[#6B7280] dark:text-[#8E8E93]"
                    >
                      {entry.path}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {entry.sizeBytes !== undefined ? (
                    <span className="text-[11px] text-[#6B7280] tabular-nums dark:text-[#8E8E93]">
                      {formatBytes(entry.sizeBytes)}
                    </span>
                  ) : null}
                  <Tooltip label="Reveal in Explorer" align="right">
                    <button
                      type="button"
                      onClick={() => onRevealPath(entry.path)}
                      aria-label={`Reveal ${entry.name} in Explorer`}
                      className="velt-motion rounded-md p-1.5 text-[#8E8E93] hover:bg-[#F7F8FA] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                    </button>
                  </Tooltip>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {!isEditing && item.type === 'code' && item.text ? (
          <div className="rounded-xl border border-[#E4E6EB] bg-white p-3.5 dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">
            <Suspense
              fallback={
                <pre
                  dir="ltr"
                  className="whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-[#111827] dark:text-[#ECECEF]"
                >
                  {item.text}
                </pre>
              }
            >
              <CodeBlock
                code={item.text}
                languageHint={item.languageHint}
                blurred={Boolean(item.sensitive && !sensitiveRevealed)}
                onReveal={() => setSensitiveRevealed(true)}
              />
            </Suspense>
          </div>
        ) : null}

        {!isEditing && item.type === 'text' && item.text ? (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-[#E4E6EB] bg-white p-4 dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">
              <p
                dir="auto"
                onClick={() => item.sensitive && setSensitiveRevealed(true)}
                className={`whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#111827] dark:text-[#ECECEF] ${
                  item.sensitive && !sensitiveRevealed ? 'cursor-pointer select-none blur-[6px]' : ''
                }`}
              >
                {item.text}
              </p>
            </div>
            {item.isSnippet && (/\{date\}|\{time\}|\{clipboard\}/i.test(item.text)) ? (
              <div className="rounded-lg border border-[#E4E6EB] bg-[#F7F8FA] px-3 py-2 text-xs dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">
                <div className="mb-1 text-[10.5px] font-medium text-[#8E8E93]">
                  Live Copy Preview (placeholders resolved):
                </div>
                <p dir="auto" className="whitespace-pre-wrap text-[#111827] dark:text-[#ECECEF]">
                  {resolveSnippetPlaceholders(item.text, { clipboardText: '<active clipboard>' })}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Preview Metadata Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-[#E4E6EB] px-4 py-1.5 text-[11px] text-[#6B7280] tabular-nums dark:border-[#2A2A2E] dark:text-[#8E8E93]">
        {renderFooterMetadata()}
      </div>
    </div>
  );
});

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Binary,
  BookmarkPlus,
  Braces,
  CaseSensitive,
  ClipboardType,
  Download,
  Eraser,
  FolderOpen,
  Hash,
  Languages,
  Link2,
  ListOrdered,
  Mail,
  Pencil,
  Pin,
  QrCode,
  Search,
  Sparkles,
  Tag,
  Trash2,
  WrapText,
} from 'lucide-react';
import {
  extractEmails,
  extractNumbers,
  extractUrls,
  type CaseTransformMode,
} from '../../shared/textIntelligence';
import type { ClipboardItem, CollectionTag } from '../../shared/types';

export interface ActionEntry {
  id: string;
  label: string;
  shortcut?: string;
  dotColor?: string;
  danger?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

interface ActionsPopoverProps {
  open: boolean;
  item: ClipboardItem;
  isQueued: boolean;
  collections: CollectionTag[];
  onClose: () => void;
  onOpenSaveAs: () => void;
  onPastePlainText: () => void;
  onQuickEdit: () => void;
  onConvertArEn: () => void;
  onConvertNumerals: () => void;
  onStripInvisible: () => void;
  onCleanArabic: () => void;
  onFixPdfBreaks: () => void;
  onFormatJson: () => void;
  onTransformCase: (mode: CaseTransformMode, label: string) => void;
  onExtractSmartList: (label: string, matches: string[]) => void;
  onScanQr: () => void;
  onRevealPath: () => void;
  onSaveAsSnippet: () => void;
  onAssignCollection: (collectionId: string | null) => void;
  onToggleQueue: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
}

export function ActionsPopover({
  open,
  item,
  isQueued,
  collections,
  onClose,
  onOpenSaveAs,
  onPastePlainText,
  onQuickEdit,
  onConvertArEn,
  onConvertNumerals,
  onStripInvisible,
  onCleanArabic,
  onFixPdfBreaks,
  onFormatJson,
  onTransformCase,
  onExtractSmartList,
  onScanQr,
  onRevealPath,
  onSaveAsSnippet,
  onAssignCollection,
  onToggleQueue,
  onTogglePin,
  onDelete,
}: ActionsPopoverProps) {
  const [filter, setFilter] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setFilter('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeBtn = listRef.current.querySelector<HTMLElement>(`[data-action-idx="${activeIndex}"]`);
    activeBtn?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const actions = useMemo<ActionEntry[]>(() => {
    const list: ActionEntry[] = [];
    const hasText = typeof item.text === 'string';

    if (hasText && item.text !== undefined) {
      const textVal = item.text;
      const foundUrls = extractUrls(textVal);
      const foundEmails = extractEmails(textVal);
      const foundNumbers = extractNumbers(textVal);

      if (foundUrls.length > 0) {
        list.push({
          id: 'extract-urls',
          label: `Extract All URLs (${foundUrls.length})`,
          icon: Link2,
          run: () => onExtractSmartList('URLs', foundUrls),
        });
      }
      if (foundEmails.length > 0) {
        list.push({
          id: 'extract-emails',
          label: `Extract All Emails (${foundEmails.length})`,
          icon: Mail,
          run: () => onExtractSmartList('Emails', foundEmails),
        });
      }
      if (foundNumbers.length > 0) {
        list.push({
          id: 'extract-numbers',
          label: `Extract All Numbers (${foundNumbers.length})`,
          icon: Binary,
          run: () => onExtractSmartList('Numbers', foundNumbers),
        });
      }

      list.push(
        {
          id: 'paste-plain',
          label: 'Paste as Plain Text',
          shortcut: 'Shift+Enter',
          icon: ClipboardType,
          run: onPastePlainText,
        },
        {
          id: 'edit',
          label: 'Quick Edit Inline',
          shortcut: 'Ctrl+E',
          icon: Pencil,
          run: onQuickEdit,
        },
        {
          id: 'ar-en',
          label: 'Convert AR ↔ EN Layout',
          shortcut: 'Ctrl+L',
          icon: Languages,
          run: onConvertArEn,
        },
        {
          id: 'numerals',
          label: 'Convert Numerals (١٢٣ ↔ 123)',
          icon: Hash,
          run: onConvertNumerals,
        },
        {
          id: 'strip-invisible',
          label: 'Strip Invisible Characters',
          icon: Eraser,
          run: onStripInvisible,
        },
        {
          id: 'clean-ar',
          label: 'Arabic Text Cleaner (Tashkeel & Spaces)',
          icon: Sparkles,
          run: onCleanArabic,
        },
        {
          id: 'fix-pdf',
          label: 'Fix PDF Line Breaks',
          icon: WrapText,
          run: onFixPdfBreaks,
        },
        {
          id: 'format-json',
          label: 'Format JSON',
          icon: Braces,
          run: onFormatJson,
        },
        {
          id: 'case-upper',
          label: 'Transform: UPPERCASE',
          icon: CaseSensitive,
          run: () => onTransformCase('upper', 'UPPERCASE'),
        },
        {
          id: 'case-lower',
          label: 'Transform: lowercase',
          icon: CaseSensitive,
          run: () => onTransformCase('lower', 'lowercase'),
        },
        {
          id: 'case-title',
          label: 'Transform: Title Case',
          icon: CaseSensitive,
          run: () => onTransformCase('title', 'Title Case'),
        },
        {
          id: 'case-camel',
          label: 'Transform: camelCase',
          icon: CaseSensitive,
          run: () => onTransformCase('camel', 'camelCase'),
        },
        {
          id: 'case-snake',
          label: 'Transform: snake_case',
          icon: CaseSensitive,
          run: () => onTransformCase('snake', 'snake_case'),
        },
        {
          id: 'snippet',
          label: item.isSnippet ? 'Edit Snippet Details' : 'Save as Reusable Snippet',
          icon: BookmarkPlus,
          run: onSaveAsSnippet,
        }
      );
    }

    if (item.type === 'image') {
      list.push({
        id: 'scan-qr',
        label: 'Scan QR Code (Offline)',
        icon: QrCode,
        run: onScanQr,
      });
    }

    if (item.type === 'files') {
      list.push({
        id: 'reveal',
        label: 'Reveal in File Explorer',
        icon: FolderOpen,
        run: onRevealPath,
      });
    }

    list.push({
      id: 'save-as',
      label: 'Save As… (Export)',
      shortcut: 'Ctrl+S',
      icon: Download,
      run: onOpenSaveAs,
    });

    list.push({
      id: 'queue',
      label: isQueued ? 'Remove from Paste Queue' : 'Add to Paste Queue',
      icon: ListOrdered,
      run: onToggleQueue,
    });

    list.push({
      id: 'pin',
      label: item.pinned ? 'Unpin Item' : 'Pin Item',
      shortcut: 'Ctrl+P',
      icon: Pin,
      run: onTogglePin,
    });

    for (const col of collections) {
      const assigned = item.collectionId === col.id;
      list.push({
        id: `col-${col.id}`,
        label: assigned ? `Remove from "${col.name}"` : `Assign Collection: ${col.name}`,
        dotColor: col.color,
        icon: Tag,
        run: () => onAssignCollection(assigned ? null : col.id),
      });
    }

    list.push({
      id: 'delete',
      label: 'Delete Item',
      shortcut: 'Del',
      danger: true,
      icon: Trash2,
      run: onDelete,
    });

    return list;
  }, [
    item,
    isQueued,
    collections,
    onOpenSaveAs,
    onPastePlainText,
    onQuickEdit,
    onConvertArEn,
    onConvertNumerals,
    onStripInvisible,
    onCleanArabic,
    onFixPdfBreaks,
    onFormatJson,
    onTransformCase,
    onExtractSmartList,
    onScanQr,
    onRevealPath,
    onSaveAsSnippet,
    onAssignCollection,
    onToggleQueue,
    onTogglePin,
    onDelete,
  ]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => a.label.toLowerCase().includes(q));
  }, [actions, filter]);

  useEffect(() => {
    setActiveIndex((idx) => (filtered.length === 0 ? 0 : Math.min(idx, filtered.length - 1)));
  }, [filtered.length]);

  if (!open) return null;

  const execute = (entry: ActionEntry) => {
    onClose();
    entry.run();
  };

  return (
    <div
      role="dialog"
      aria-label="Item Actions"
      className="velt-pop-in absolute right-0 top-full z-50 mt-1.5 w-72 overflow-hidden rounded-xl border border-[#E4E6EB] bg-white shadow-2xl dark:border-[#2A2A2E] dark:bg-[#1A1A1E]"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          if (filtered.length > 0) {
            setActiveIndex((prev) => (prev + 1) % filtered.length);
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          if (filtered.length > 0) {
            setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          const chosen = filtered[activeIndex];
          if (chosen) execute(chosen);
        }
      }}
    >
      <div className="flex items-center gap-2 border-b border-[#E4E6EB] px-2.5 py-2 dark:border-[#2A2A2E]">
        <Search className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setActiveIndex(0);
          }}
          placeholder="Filter actions…"
          aria-label="Filter item actions"
          className="w-full bg-transparent text-xs text-[#111827] placeholder:text-[#8E8E93] focus:outline-none dark:text-[#ECECEF]"
        />
      </div>

      <div ref={listRef} className="velt-scroll max-h-64 overflow-y-auto p-1">
        {filtered.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-[#8E8E93]">No matching actions</div>
        ) : (
          filtered.map((entry, idx) => {
            const Icon = entry.icon;
            const isSelected = idx === activeIndex;
            return (
              <button
                key={entry.id}
                type="button"
                data-action-idx={idx}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => execute(entry)}
                className={`velt-motion flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] ${
                  isSelected
                    ? 'bg-[#4F6CC7]/[0.14] text-[#111827] dark:text-[#ECECEF]'
                    : entry.danger
                      ? 'text-rose-600 hover:bg-rose-500/10 dark:text-rose-400'
                      : 'text-[#111827] hover:bg-[#F7F8FA] dark:text-[#ECECEF] dark:hover:bg-[#121214]/60'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {entry.dotColor ? (
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: entry.dotColor }}
                    />
                  ) : (
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        entry.danger ? 'text-rose-500' : 'text-[#8E8E93]'
                      }`}
                    />
                  )}
                  <span className="truncate">{entry.label}</span>
                </span>
                {entry.shortcut ? (
                  <kbd className="shrink-0 rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] text-[#6B7280] dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#8E8E93]">
                    {entry.shortcut}
                  </kbd>
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

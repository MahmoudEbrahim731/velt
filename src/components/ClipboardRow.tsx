import React from 'react';
import {
  Bookmark,
  CheckSquare,
  Code2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Palette,
  Pin,
  ShieldAlert,
  Square,
  Trash2,
} from 'lucide-react';
import type { ClipboardItem, CollectionTag } from '../../shared/types';
import { formatRelativeTime } from '../utils/format';

interface ClipboardRowProps {
  item: ClipboardItem;
  selected: boolean;
  checked: boolean;
  multiSelectActive: boolean;
  quickIndex?: number;
  queuePosition?: number;
  collection?: CollectionTag;
  ocrMatched?: boolean;
  searchQuery: string;
  nowMs: number;
  onSelect: (id: string, isCtrlClick: boolean) => void;
  onToggleCheck: (id: string) => void;
  onTogglePin: (id: string) => void;
  onDoubleClick: (id: string) => void;
  onDelete: (id: string) => void;
  onStartDrag: (id: string) => void;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;

  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let matchIdx = lowerText.indexOf(lowerQ, cursor);
  let keyIdx = 0;

  while (matchIdx !== -1 && keyIdx < 16) {
    if (matchIdx > cursor) {
      parts.push(text.slice(cursor, matchIdx));
    }
    parts.push(
      <mark
        key={keyIdx++}
        className="rounded-[2px] bg-[#4F6CC7]/[0.22] px-0.5 text-inherit"
      >
        {text.slice(matchIdx, matchIdx + q.length)}
      </mark>
    );
    cursor = matchIdx + q.length;
    matchIdx = lowerText.indexOf(lowerQ, cursor);
  }

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return <>{parts}</>;
}

function ItemBadge({ item }: { item: ClipboardItem }) {
  if (item.type === 'color' && item.colorHex) {
    return (
      <span
        aria-hidden="true"
        className="h-7 w-7 shrink-0 rounded-md border border-black/15 shadow-inner dark:border-white/15"
        style={{ backgroundColor: item.colorHex }}
      />
    );
  }

  if (item.type === 'image' && item.assetFile) {
    return (
      <img
        src={window.velt.getAssetThumbUrl(item.assetFile)}
        alt=""
        width={28}
        height={28}
        loading="lazy"
        decoding="async"
        className="h-7 w-7 shrink-0 rounded-md border border-[#E4E6EB] object-cover dark:border-[#2A2A2E]"
      />
    );
  }

  const iconClass = 'h-3.5 w-3.5';
  let Icon = FileText;
  let tone = 'bg-[#F7F8FA] text-[#6B7280] dark:bg-[#121214] dark:text-[#8E8E93]';

  if (item.sensitive) {
    Icon = ShieldAlert;
    tone = 'bg-amber-500/15 text-amber-600 dark:text-amber-400';
  } else if (item.isSnippet) {
    Icon = Bookmark;
    tone = 'bg-[#4F6CC7]/15 text-[#435EB5] dark:text-[#7A93E6]';
  } else {
    switch (item.type) {
      case 'link':
        Icon = Link2;
        tone = 'bg-sky-500/12 text-sky-600 dark:text-sky-400';
        break;
      case 'code':
        Icon = Code2;
        tone = 'bg-[#4F6CC7]/12 text-[#435EB5] dark:text-[#7A93E6]';
        break;
      case 'files':
        Icon = FolderOpen;
        tone = 'bg-amber-500/12 text-amber-600 dark:text-amber-400';
        break;
      case 'image':
        Icon = ImageIcon;
        tone = 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400';
        break;
      case 'color':
        Icon = Palette;
        tone = 'bg-rose-500/12 text-rose-600 dark:text-rose-400';
        break;
    }
  }

  return (
    <span
      aria-hidden="true"
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${tone}`}
    >
      <Icon className={iconClass} />
    </span>
  );
}

export const ClipboardRow = React.memo(function ClipboardRow({
  item,
  selected,
  checked,
  multiSelectActive,
  quickIndex,
  queuePosition,
  collection,
  ocrMatched,
  searchQuery,
  nowMs,
  onSelect,
  onToggleCheck,
  onTogglePin,
  onDoubleClick,
  onDelete,
  onStartDrag,
}: ClipboardRowProps) {
  const isDraggableOut = item.type === 'image' || item.type === 'files';
  const titleText =
    item.isSnippet && item.snippetTitle ? item.snippetTitle : item.previewText || '(Empty)';

  return (
    <div
      draggable={isDraggableOut}
      onDragStart={(e) => {
        if (!isDraggableOut) return;
        e.preventDefault();
        onStartDrag(item.id);
      }}
      className={`clipboard-row velt-motion group relative flex h-[52px] w-full items-center gap-1.5 rounded-lg px-2 ${
        checked
          ? 'bg-[#4F6CC7]/[0.16] ring-1 ring-[#4F6CC7]/45'
          : selected
            ? 'bg-[#4F6CC7]/[0.10] text-[#111827] dark:bg-[#4F6CC7]/[0.12] dark:text-[#ECECEF]'
            : 'text-[#111827] hover:bg-[#F7F8FA] dark:text-[#ECECEF] dark:hover:bg-[#1A1A1E]'
      }`}
    >
      {/* Crisp 2px left cobalt accent bar on focused item */}
      {selected ? (
        <span
          aria-hidden="true"
          className="absolute bottom-1.5 left-0 top-1.5 w-[2px] rounded-r bg-[#4F6CC7]"
        />
      ) : null}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleCheck(item.id);
        }}
        aria-label={checked ? 'Deselect item' : 'Select item for merge or queue'}
        className={`velt-motion shrink-0 rounded p-0.5 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] ${
          multiSelectActive || checked
            ? 'opacity-100 text-[#4F6CC7]'
            : 'opacity-0 text-[#8E8E93] group-hover:opacity-100 hover:text-[#111827] dark:hover:text-[#ECECEF]'
        }`}
      >
        {checked ? (
          <CheckSquare className="h-3.5 w-3.5" />
        ) : (
          <Square className="h-3.5 w-3.5" />
        )}
      </button>

      <button
        type="button"
        data-item-id={item.id}
        onClick={(e) => onSelect(item.id, e.ctrlKey || e.metaKey)}
        onDoubleClick={() => onDoubleClick(item.id)}
        aria-selected={selected}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded text-left focus:outline-none focus:ring-0"
      >
        <ItemBadge item={item} />

        <div className="min-w-0 flex-1">
          <div
            dir="auto"
            className={`truncate text-[12.5px] font-medium leading-snug text-[#111827] dark:text-[#ECECEF] ${
              item.sensitive ? 'select-none blur-[4px]' : ''
            }`}
          >
            {item.sensitive ? (
              titleText
            ) : (
              <HighlightedText text={titleText} query={searchQuery} />
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-[#6B7280] dark:text-[#8E8E93]">
            <span className="max-w-[110px] truncate">
              <HighlightedText text={item.sourceApp} query={searchQuery} />
            </span>
            <span aria-hidden="true" className="opacity-50">
              ·
            </span>
            <span className="tabular-nums">{formatRelativeTime(item.updatedAt, nowMs)}</span>
            {collection ? (
              <span className="inline-flex items-center gap-1 rounded bg-[#E4E6EB]/60 px-1.5 py-0.5 text-[9.5px] font-medium text-[#111827] dark:bg-[#2A2A2E] dark:text-[#ECECEF]">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: collection.color }}
                />
                <span>{collection.name}</span>
              </span>
            ) : null}
            {ocrMatched ? (
              <span className="rounded bg-[#4F6CC7]/15 px-1 py-0.5 text-[9.5px] font-semibold text-[#435EB5] dark:text-[#7A93E6]">
                OCR match
              </span>
            ) : null}
            {item.sensitive ? (
              <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[9.5px] font-semibold text-amber-600 dark:text-amber-400">
                Sensitive
              </span>
            ) : null}
            {queuePosition !== undefined ? (
              <span className="rounded bg-emerald-500/15 px-1 py-0.5 font-mono text-[9.5px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                Q{queuePosition}
              </span>
            ) : null}
          </div>
        </div>

        {quickIndex !== undefined && quickIndex >= 1 && quickIndex <= 9 ? (
          <span
            aria-hidden="true"
            className={`shrink-0 font-mono text-[10px] tabular-nums leading-none ${
              selected
                ? 'rounded bg-[#4F6CC7]/15 px-1.5 py-0.5 font-medium text-[#4F6CC7] dark:text-[#7A93E6]'
                : 'px-1 text-[#8E8E93]/75'
            }`}
          >
            {quickIndex}
          </span>
        ) : null}
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onTogglePin(item.id);
        }}
        title={item.pinned ? 'Unpin (Ctrl+P)' : 'Pin (Ctrl+P)'}
        aria-label={item.pinned ? 'Unpin item' : 'Pin item'}
        className={`velt-motion shrink-0 rounded p-1 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
          item.pinned
            ? 'text-amber-500 opacity-100 hover:bg-amber-500/12'
            : 'text-[#8E8E93] opacity-0 group-hover:opacity-100 hover:bg-amber-500/12 hover:text-amber-500'
        }`}
      >
        <Pin className={`h-3.5 w-3.5 ${item.pinned ? 'fill-amber-500' : ''}`} />
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(item.id);
        }}
        title="Delete (4s Undo)"
        aria-label="Delete item"
        className="velt-motion shrink-0 rounded p-1 text-[#8E8E93] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-rose-500/12 hover:text-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
});

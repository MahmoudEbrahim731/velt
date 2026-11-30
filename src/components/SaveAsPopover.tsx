import { useEffect, useRef, useState } from 'react';
import {
  File,
  FileCode2,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { getAvailableExportFormats, type ExportFormatOption } from '../../shared/exportFormats';
import type { ClipboardItem, ExportFormat } from '../../shared/types';

interface SaveAsPopoverProps {
  open: boolean;
  item: ClipboardItem;
  busyFormat: ExportFormat | null;
  onClose: () => void;
  onSelectFormat: (format: ExportFormat) => void;
}

function formatIcon(format: ExportFormat) {
  switch (format) {
    case 'png':
    case 'jpg':
    case 'webp':
      return FileImage;
    case 'xlsx':
    case 'csv':
      return FileSpreadsheet;
    case 'json':
      return FileJson;
    case 'code':
      return FileCode2;
    case 'txt':
    case 'md':
      return FileText;
    default:
      return File;
  }
}

export function SaveAsPopover({
  open,
  item,
  busyFormat,
  onClose,
  onSelectFormat,
}: SaveAsPopoverProps) {
  const options: ExportFormatOption[] = getAvailableExportFormats(item);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setActiveIndex(0);
      setTimeout(() => containerRef.current?.focus(), 0);
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      role="dialog"
      aria-label="Save As Format"
      className="velt-pop-in absolute right-0 top-full z-50 mt-1.5 w-64 overflow-hidden rounded-xl border border-[#E4E6EB] bg-white shadow-2xl focus:outline-none dark:border-[#2A2A2E] dark:bg-[#1A1A1E]"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          if (options.length > 0) {
            setActiveIndex((prev) => (prev + 1) % options.length);
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          if (options.length > 0) {
            setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          const chosen = options[activeIndex];
          if (chosen && !busyFormat) {
            onClose();
            onSelectFormat(chosen.format);
          }
        }
      }}
    >
      <div className="flex items-center justify-between border-b border-[#E4E6EB] px-3 py-2 text-[11px] font-semibold text-[#6B7280] dark:border-[#2A2A2E] dark:text-[#8E8E93]">
        <span>Save As…</span>
        <kbd className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] font-normal dark:border-[#2A2A2E] dark:bg-[#121214]">
          Ctrl+S
        </kbd>
      </div>

      <div className="velt-scroll max-h-64 overflow-y-auto p-1">
        {options.map((opt, idx) => {
          const Icon = formatIcon(opt.format);
          const isSelected = idx === activeIndex;
          const isBusy = busyFormat === opt.format;
          return (
            <button
              key={opt.format}
              type="button"
              disabled={Boolean(busyFormat)}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => {
                onClose();
                onSelectFormat(opt.format);
              }}
              className={`velt-motion flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] disabled:opacity-60 ${
                isSelected
                  ? 'bg-[#4F6CC7]/[0.14] text-[#111827] dark:text-[#ECECEF]'
                  : 'text-[#111827] hover:bg-[#F7F8FA] dark:text-[#ECECEF] dark:hover:bg-[#121214]/60'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#4F6CC7]" />
                <span className="truncate">{isBusy ? 'Exporting…' : opt.label}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {opt.hint ? (
                  <span className="rounded bg-[#4F6CC7]/12 px-1 py-0.5 text-[9.5px] font-medium text-[#435EB5] dark:text-[#7A93E6]">
                    {opt.hint}
                  </span>
                ) : null}
                <kbd className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] text-[#6B7280] dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#8E8E93]">
                  .{opt.ext}
                </kbd>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

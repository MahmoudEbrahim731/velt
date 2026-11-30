import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, BookmarkPlus, Copy, Languages, Sparkles, X } from 'lucide-react';
import {
  cleanArabicText,
  convertArEnLayout,
  type LayoutDirection,
} from '../../shared/textIntelligence';

interface ScratchpadModalProps {
  open: boolean;
  initialText?: string;
  onClose: () => void;
  onCopyOutput: (text: string) => void;
  onSaveAsSnippet: (text: string) => void;
}

export function ScratchpadModal({
  open,
  initialText = '',
  onClose,
  onCopyOutput,
  onSaveAsSnippet,
}: ScratchpadModalProps) {
  const [input, setInput] = useState(initialText);
  const [direction, setDirection] = useState<LayoutDirection>('auto');

  useEffect(() => {
    if (open) {
      setInput(initialText);
    }
  }, [open, initialText]);

  const { converted, appliedDirection } = useMemo(
    () => convertArEnLayout(input, direction),
    [input, direction]
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scratchpad-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="velt-pop-in overscroll-contain w-full max-w-xl rounded-2xl border border-[#E4E6EB] bg-white shadow-2xl dark:border-[#2A2A2E] dark:bg-[#1A1A1E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E4E6EB] px-4 py-3 dark:border-[#2A2A2E]">
          <div className="flex items-center gap-2">
            <Languages className="h-4 w-4 text-[#4F6CC7]" aria-hidden="true" />
            <h2
              id="scratchpad-title"
              className="text-sm font-semibold text-[#111827] dark:text-[#ECECEF]"
            >
              AR ↔ EN Live Scratchpad
            </h2>
            <span className="rounded bg-[#4F6CC7]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#435EB5] dark:text-[#7A93E6]">
              {appliedDirection === 'en-to-ar' ? 'EN → AR' : 'AR → EN'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scratchpad"
            className="velt-motion rounded-md p-1 text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-[#E4E6EB] bg-[#F7F8FA] p-0.5 dark:border-[#2A2A2E] dark:bg-[#121214]">
              {(
                [
                  ['auto', 'Auto'],
                  ['en-to-ar', 'EN → AR'],
                  ['ar-to-en', 'AR → EN'],
                ] as Array<[LayoutDirection, string]>
              ).map(([dir, label]) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirection(dir)}
                  className={`velt-motion rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    direction === dir
                      ? 'bg-white text-[#111827] shadow-sm dark:bg-[#1A1A1E] dark:text-[#ECECEF]'
                      : 'text-[#6B7280] hover:text-[#111827] dark:text-[#8E8E93] dark:hover:text-[#ECECEF]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInput(cleanArabicText(input))}
                disabled={!input.trim()}
                className="inline-flex items-center gap-1 rounded-md border border-[#E4E6EB] px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] disabled:opacity-40 dark:border-[#2A2A2E] dark:text-[#ECECEF] dark:hover:bg-[#121214]"
              >
                <Sparkles className="h-3 w-3 text-[#4F6CC7]" />
                <span>Clean Tashkeel</span>
              </button>
              <button
                type="button"
                onClick={() => setInput(converted)}
                disabled={!converted}
                className="inline-flex items-center gap-1 rounded-md border border-[#E4E6EB] px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] disabled:opacity-40 dark:border-[#2A2A2E] dark:text-[#ECECEF] dark:hover:bg-[#121214]"
              >
                <ArrowLeftRight className="h-3 w-3 text-[#8E8E93]" />
                <span>Swap</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="scratchpad-input" className="mb-1 block text-[11px] font-medium text-[#8E8E93]">
                Type or paste wrong-layout text (e.g. hgsghl ugd;l)
              </label>
              <textarea
                id="scratchpad-input"
                dir="auto"
                autoFocus
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type here…"
                className="velt-scroll h-44 w-full resize-none rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-3 text-xs leading-relaxed text-[#111827] focus:border-[#4F6CC7] focus:outline-none focus:ring-2 focus:ring-[#4F6CC7]/25 dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#ECECEF]"
              />
            </div>

            <div>
              <label htmlFor="scratchpad-output" className="mb-1 block text-[11px] font-medium text-[#8E8E93]">
                Live converted output
              </label>
              <textarea
                id="scratchpad-output"
                dir="auto"
                readOnly
                value={converted}
                placeholder="Converted output appears instantly…"
                className="velt-scroll h-44 w-full resize-none rounded-xl border border-[#E4E6EB] bg-white p-3 text-xs leading-relaxed text-[#111827] focus:border-[#4F6CC7] focus:outline-none focus:ring-2 focus:ring-[#4F6CC7]/25 dark:border-[#2A2A2E] dark:bg-[#121214]/70 dark:text-[#ECECEF]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setInput('')}
              disabled={!input}
              className="rounded-md px-2 py-1 text-[11.5px] text-[#8E8E93] hover:bg-[#F7F8FA] hover:text-[#111827] disabled:opacity-40 dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]"
            >
              Clear
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!converted.trim()}
                onClick={() => onSaveAsSnippet(converted)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EB] px-3 py-1.5 font-medium text-[#111827] hover:bg-[#F7F8FA] disabled:opacity-40 dark:border-[#2A2A2E] dark:text-[#ECECEF] dark:hover:bg-[#121214]"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save as Snippet</span>
              </button>
              <button
                type="button"
                disabled={!converted.trim()}
                onClick={() => onCopyOutput(converted)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F6CC7] px-3 py-1.5 font-medium text-white hover:bg-[#435EB5] disabled:opacity-40"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Output</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

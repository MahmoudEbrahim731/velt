import { useEffect, useState } from 'react';
import { Bookmark, X } from 'lucide-react';
import { resolveSnippetPlaceholders } from '../../shared/textIntelligence';
import type { CollectionTag } from '../../shared/types';

interface SnippetModalProps {
  open: boolean;
  editingId?: string;
  initialTitle: string;
  initialText: string;
  initialPinned: boolean;
  initialCollectionId?: string | null;
  collections: CollectionTag[];
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    title: string;
    text: string;
    pinned: boolean;
    collectionId?: string | null;
  }) => void;
}

export function SnippetModal({
  open,
  editingId,
  initialTitle,
  initialText,
  initialPinned,
  initialCollectionId,
  collections,
  onClose,
  onSave,
}: SnippetModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [text, setText] = useState(initialText);
  const [pinned, setPinned] = useState(initialPinned);
  const [collectionId, setCollectionId] = useState<string>(initialCollectionId ?? '');

  useEffect(() => {
    if (open) {
      setTitle(initialTitle);
      setText(initialText);
      setPinned(initialPinned);
      setCollectionId(initialCollectionId ?? '');
    }
  }, [open, initialTitle, initialText, initialPinned, initialCollectionId]);

  if (!open) return null;

  const insertToken = (token: string) => {
    setText((prev) => (prev ? `${prev} ${token}` : token));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="snippet-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="velt-pop-in overscroll-contain w-full max-w-md rounded-2xl border border-[#E4E6EB] bg-white shadow-2xl dark:border-[#2A2A2E] dark:bg-[#1A1A1E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E4E6EB] px-4 py-3 dark:border-[#2A2A2E]">
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-[#4F6CC7]" aria-hidden="true" />
            <h2
              id="snippet-modal-title"
              className="text-sm font-semibold text-[#111827] dark:text-[#ECECEF]"
            >
              {editingId ? 'Edit Reusable Snippet' : 'New Reusable Snippet'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close snippet editor"
            className="velt-motion rounded-md p-1 text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827] dark:text-[#8E8E93] dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            onSave({
              id: editingId,
              title,
              text,
              pinned,
              collectionId: collectionId || null,
            });
          }}
          className="space-y-3 p-4 text-xs"
        >
          <div>
            <label
              htmlFor="snippet-title-input"
              className="mb-1 block font-medium text-[#111827] dark:text-[#ECECEF]"
            >
              Snippet Name
            </label>
            <input
              id="snippet-title-input"
              type="text"
              dir="auto"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Daily Standup, Arabic Greeting…"
              className="w-full rounded-lg border border-[#E4E6EB] bg-[#F7F8FA] px-3 py-1.5 text-xs text-[#111827] focus:border-[#4F6CC7] focus:outline-none focus:ring-2 focus:ring-[#4F6CC7]/25 dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#ECECEF]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="snippet-body-input"
                className="font-medium text-[#111827] dark:text-[#ECECEF]"
              >
                Content
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => insertToken('{date}')}
                  className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] text-[#111827] hover:border-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#ECECEF]"
                >
                  + {'{date}'}
                </button>
                <button
                  type="button"
                  onClick={() => insertToken('{time}')}
                  className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] text-[#111827] hover:border-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#ECECEF]"
                >
                  + {'{time}'}
                </button>
                <button
                  type="button"
                  onClick={() => insertToken('{clipboard}')}
                  className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] text-[#111827] hover:border-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#ECECEF]"
                >
                  + {'{clipboard}'}
                </button>
              </div>
            </div>
            <textarea
              id="snippet-body-input"
              dir="auto"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write reusable text…"
              className="velt-scroll h-32 w-full resize-none rounded-lg border border-[#E4E6EB] bg-[#F7F8FA] p-2.5 text-xs leading-relaxed text-[#111827] focus:border-[#4F6CC7] focus:outline-none focus:ring-2 focus:ring-[#4F6CC7]/25 dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#ECECEF]"
            />
            <p className="mt-1 text-[10.5px] text-[#8E8E93]">
              Supports {'{date}'}, {'{time}'}, {'{clipboard}'}
            </p>
          </div>

          {/\{date\}|\{time\}|\{clipboard\}/i.test(text) ? (
            <div className="rounded-lg border border-[#4F6CC7]/25 bg-[#4F6CC7]/[0.08] px-2.5 py-1.5 text-[11px] text-[#111827] dark:text-[#ECECEF]">
              Preview:{' '}
              <span dir="auto">
                {resolveSnippetPlaceholders(text, { clipboardText: '<active clipboard>' })}
              </span>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-[#111827] dark:text-[#ECECEF]">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#4F6CC7]"
              />
              <span>Pin snippet</span>
            </label>

            <div className="flex items-center gap-1.5">
              <label htmlFor="snippet-collection" className="text-[11px] text-[#8E8E93]">
                Collection:
              </label>
              <select
                id="snippet-collection"
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                className="rounded-md border border-[#E4E6EB] bg-[#F7F8FA] px-2 py-1 text-[11px] text-[#111827] dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#ECECEF]"
              >
                <option value="">None</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E4E6EB] px-3 py-1.5 font-medium text-[#111827] hover:bg-[#F7F8FA] dark:border-[#2A2A2E] dark:text-[#ECECEF] dark:hover:bg-[#121214]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!text.trim()}
              className="rounded-lg bg-[#4F6CC7] px-3.5 py-1.5 font-medium text-white hover:bg-[#435EB5] disabled:opacity-40"
            >
              Save Snippet
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

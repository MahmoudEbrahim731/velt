import { Keyboard, X } from 'lucide-react';
import type { GlobalShortcutConfig } from '../../shared/types';

interface ShortcutsModalProps {
  open: boolean;
  shortcuts: GlobalShortcutConfig;
  onClose: () => void;
}

export function ShortcutsModal({ open, shortcuts, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  const groups = [
    {
      title: 'Global Windows Hotkeys (Customizable)',
      items: [
        { keys: shortcuts.toggleWindow || 'Unset', desc: 'Show or hide Velt on active monitor' },
        { keys: shortcuts.screenOcr || 'Unset', desc: 'Offline Screen Region OCR & QR (AR + EN)' },
        { keys: shortcuts.screenColorPicker || 'Unset', desc: 'Screen Color Picker loupe (#HEX)' },
        { keys: shortcuts.pasteQueueNext || 'Unset', desc: 'Paste next item from FIFO Queue' },
        { keys: shortcuts.convertClipboard || 'Unset', desc: 'Convert OS clipboard AR ↔ EN in place' },
        { keys: shortcuts.togglePause || 'Unset', desc: 'Pause / Incognito clipboard recording' },
        { keys: shortcuts.toggleFloating || 'Unset', desc: 'Toggle floating quick-launch button' },
        ...(shortcuts.cleanClipboard
          ? [{ keys: shortcuts.cleanClipboard, desc: 'Quick clean OS clipboard text' }]
          : []),
      ],
    },
    {
      title: 'Navigation & Direct Paste',
      items: [
        { keys: '↑ / ↓', desc: 'Move between clipboard items' },
        { keys: 'Enter', desc: 'Direct Auto-Paste into previous window' },
        { keys: 'Shift + Enter', desc: 'Paste as Plain Text (strip formatting)' },
        { keys: 'Ctrl + Enter', desc: 'Open Actions popover for selected item' },
        { keys: 'Ctrl + 1–9', desc: 'Quick Direct Auto-Paste item 1–9' },
        { keys: 'Ctrl + Click', desc: 'Multi-select items to merge or queue' },
        { keys: 'Ctrl + K', desc: 'Focus search bar' },
        { keys: 'Esc', desc: 'Clear search, close modal, or hide Velt' },
      ],
    },
    {
      title: 'Text Intelligence & Guide',
      items: [
        { keys: 'F1', desc: 'Open Bilingual How to Use & Features Guide' },
        { keys: 'Ctrl + S', desc: 'Save As / Export selected item (PDF, Excel, CSV, Image, JSON)' },
        { keys: 'Ctrl + L', desc: 'Convert selected item AR ↔ EN layout' },
        { keys: 'Ctrl + Shift + S', desc: 'Open live AR ↔ EN Scratchpad' },
        { keys: 'Ctrl + E', desc: 'Quick Edit selected text item inline' },
        { keys: 'Ctrl + O', desc: 'Open selected Link URL in browser' },
        { keys: 'Ctrl + P', desc: 'Pin or unpin selected item' },
        { keys: 'Delete', desc: 'Delete item (4s Undo window)' },
        { keys: 'Ctrl + Z', desc: 'Undo last deleted item' },
        { keys: 'Ctrl + D', desc: 'Switch Dark / Light mode' },
        { keys: 'Ctrl + / or ?', desc: 'Open or close this shortcuts guide' },
      ],
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="velt-pop-in overscroll-contain w-full max-w-lg rounded-2xl border border-[#E4E6EB] bg-white shadow-2xl dark:border-[#2A2A2E] dark:bg-[#1A1A1E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E4E6EB] px-4 py-3 dark:border-[#2A2A2E]">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#4F6CC7]" aria-hidden="true" />
            <h2 id="shortcuts-title" className="text-sm font-semibold text-[#111827] dark:text-[#ECECEF]">
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts guide"
            className="velt-motion rounded-md p-1 text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="velt-scroll max-h-[410px] space-y-4 overflow-y-auto p-4">
          {groups.map((group) => (
            <div key={group.title}>
              <h3 className="mb-2 text-[11px] font-semibold text-[#6B7280] dark:text-[#8E8E93]">
                {group.title}
              </h3>
              <div className="divide-y divide-[#E4E6EB] rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] dark:divide-[#2A2A2E] dark:border-[#2A2A2E] dark:bg-[#121214]">
                {group.items.map((row) => (
                  <div
                    key={`${group.title}-${row.desc}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <span className="text-[#111827] dark:text-[#ECECEF]">{row.desc}</span>
                    <kbd className="shrink-0 rounded border border-[#E4E6EB] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#111827] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]">
                      {row.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

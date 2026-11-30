import { Sparkles, X } from 'lucide-react';

interface OnboardingCardProps {
  onDismiss: () => void;
}

export function OnboardingCard({ onDismiss }: OnboardingCardProps) {
  return (
    <section
      aria-label="Getting started with Velt"
      className="mx-3 mt-2.5 flex items-start justify-between gap-3 rounded-xl border border-[#4F6CC7]/30 bg-[#4F6CC7]/[0.08] px-3.5 py-2.5 text-xs text-[#111827] dark:border-[#4F6CC7]/25 dark:bg-[#4F6CC7]/[0.10] dark:text-[#ECECEF]"
    >
      <div className="flex items-start gap-2.5">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#4F6CC7]" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-[#111827] dark:text-[#ECECEF]">
            Welcome to Velt — everything stays 100% local on your machine
          </p>
          <p className="text-[11.5px] text-[#6B7280] dark:text-[#8E8E93]">
            Press <kbd className="rounded border border-[#E4E6EB] bg-white px-1 py-0.5 font-mono text-[10px] dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">Alt+V</kbd> to summon,{' '}
            <kbd className="rounded border border-[#E4E6EB] bg-white px-1 py-0.5 font-mono text-[10px] dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">Ctrl+Enter</kbd> for Actions,{' '}
            <kbd className="rounded border border-[#E4E6EB] bg-white px-1 py-0.5 font-mono text-[10px] dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">F1</kbd> for the Bilingual Guide, or{' '}
            <kbd className="rounded border border-[#E4E6EB] bg-white px-1 py-0.5 font-mono text-[10px] dark:border-[#2A2A2E] dark:bg-[#1A1A1E]">Ctrl+/</kbd> for shortcuts.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss welcome card"
        className="velt-motion rounded-md p-1 text-[#6B7280] hover:bg-[#4F6CC7]/15 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </section>
  );
}

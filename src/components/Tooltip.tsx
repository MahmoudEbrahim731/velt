import React from 'react';

interface TooltipProps {
  label: string;
  shortcut?: string;
  align?: 'center' | 'right' | 'left';
  position?: 'top' | 'bottom';
  children: React.ReactNode;
}

export function Tooltip({
  label,
  shortcut,
  align = 'center',
  position = 'bottom',
  children,
}: TooltipProps) {
  const alignClass =
    align === 'right'
      ? 'right-0'
      : align === 'left'
        ? 'left-0'
        : 'left-1/2 -translate-x-1/2';

  const posClass = position === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5';

  return (
    <div className="relative inline-flex group/tip">
      {children}
      <div
        role="tooltip"
        className={`pointer-events-none absolute ${posClass} ${alignClass} z-50 hidden group-hover/tip:flex group-focus-within/tip:flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E4E6EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] shadow-lg dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]`}
      >
        <span>{label}</span>
        {shortcut ? (
          <kbd className="rounded border border-[#E4E6EB] bg-[#F7F8FA] px-1 py-0.5 font-mono text-[10px] leading-none text-[#6B7280] dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#8E8E93]">
            {shortcut}
          </kbd>
        ) : null}
      </div>
    </div>
  );
}

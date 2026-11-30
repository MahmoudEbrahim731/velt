import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface HorizontalScrollStripProps {
  children: ReactNode;
  activeKey?: string;
  role?: string;
  ariaLabel?: string;
  className?: string;
  contentClassName?: string;
}

export function HorizontalScrollStrip({
  children,
  activeKey,
  role,
  ariaLabel,
  className = '',
  contentClassName = '',
}: HorizontalScrollStripProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    updateScrollState();
    el.addEventListener('scroll', updateScrollState, { passive: true });

    const ro = new ResizeObserver(() => {
      updateScrollState();
    });
    ro.observe(el);

    return () => {
      el.removeEventListener('scroll', updateScrollState);
      ro.disconnect();
    };
  }, [updateScrollState, children]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || !activeKey) return;
    const activeEl = el.querySelector<HTMLElement>('[data-scroll-active="true"]');
    activeEl?.scrollIntoView({
      behavior: 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [activeKey]);

  const scrollByAmount = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className={`relative flex min-w-0 items-center ${className}`}>
      <div
        ref={scrollerRef}
        role={role}
        aria-label={ariaLabel}
        onWheel={(e) => {
          const el = e.currentTarget;
          if (el.scrollWidth <= el.clientWidth) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            el.scrollLeft += e.deltaY;
          }
        }}
        className={`no-scrollbar flex min-w-0 flex-1 items-center overflow-x-auto ${contentClassName}`}
      >
        {children}
      </div>

      {canScrollLeft ? (
        <div className="pointer-events-none absolute bottom-0 left-0 top-0 flex items-center bg-gradient-to-r from-[#F7F8FA] via-[#F7F8FA]/90 to-transparent pr-3 dark:from-[#121214] dark:via-[#121214]/90">
          <button
            type="button"
            onClick={() => scrollByAmount(-140)}
            aria-label="Scroll left"
            className="velt-motion pointer-events-auto flex h-5 w-5 items-center justify-center rounded-md border border-[#E4E6EB] bg-white/95 text-[#6B7280] shadow-sm hover:border-[#4F6CC7]/50 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E]/95 dark:text-[#8E8E93] dark:hover:text-[#ECECEF]"
          >
            <ChevronLeft className="h-3 w-3" />
          </button>
        </div>
      ) : null}

      {canScrollRight ? (
        <div className="pointer-events-none absolute bottom-0 right-0 top-0 flex items-center bg-gradient-to-l from-[#F7F8FA] via-[#F7F8FA]/90 to-transparent pl-3 dark:from-[#121214] dark:via-[#121214]/90">
          <button
            type="button"
            onClick={() => scrollByAmount(140)}
            aria-label="Scroll right"
            className="velt-motion pointer-events-auto flex h-5 w-5 items-center justify-center rounded-md border border-[#E4E6EB] bg-white/95 text-[#6B7280] shadow-sm hover:border-[#4F6CC7]/50 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E]/95 dark:text-[#8E8E93] dark:hover:text-[#ECECEF]"
          >
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

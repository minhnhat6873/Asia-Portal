"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

type PageItem = number | "gap";

/** Page numbers with gaps: 1 2 3 4 5 … 12, 1 … 6 7 8 … 12, 1 … 8 9 10 11 12. */
export function pageItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, "gap", totalPages];
  if (page >= totalPages - 3) return [1, "gap", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  return [1, "gap", page - 1, page, page + 1, "gap", totalPages];
}

interface Props {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

interface Blob { left: number; right: number; dir: 1 | -1 | 0 }

/**
 * Pill-shaped pager whose active dot "flows" to the new page: the leading edge moves first and the
 * trailing edge catches up, so the dot stretches like a drop of liquid before settling.
 */
export function LiquidPagination({ page, totalPages, onChange, disabled = false, ariaLabel = "Chuyển trang", className = "" }: Props) {
  const count = Math.max(1, totalPages);
  const current = Math.min(Math.max(1, page), count);
  const items = pageItems(current, count);
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef(new Map<number, HTMLButtonElement>());
  const previous = useRef<{ page: number; measured: boolean }>({ page: current, measured: false });
  const [blob, setBlob] = useState<Blob | null>(null);

  useLayoutEffect(() => {
    const measure = (animate: boolean) => {
      const track = trackRef.current;
      const button = buttonRefs.current.get(current);
      if (!track || !button) return;
      const left = button.offsetLeft;
      const right = track.clientWidth - left - button.offsetWidth;
      const dir = !animate || !previous.current.measured ? 0 : current > previous.current.page ? 1 : current < previous.current.page ? -1 : 0;
      previous.current = { page: current, measured: true };
      setBlob({ left, right, dir });
    };
    measure(true);
    const track = trackRef.current;
    if (!track) return;
    const observer = new ResizeObserver(() => measure(false));
    observer.observe(track);
    return () => observer.disconnect();
  }, [current, count]);

  // Moving right: the right edge leads and the left edge trails (and the reverse when moving left).
  const fast = "260ms cubic-bezier(0.3, 0.9, 0.4, 1)";
  const slow = "520ms cubic-bezier(0.65, 0, 0.25, 1)";
  const transition = !blob || blob.dir === 0 ? "none" : blob.dir === 1 ? `left ${slow}, right ${fast}` : `left ${fast}, right ${slow}`;

  const arrow = "grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent";

  return (
    <nav aria-label={ariaLabel} className={`inline-flex max-w-full items-center rounded-full bg-white p-1 shadow-[0_8px_24px_rgba(15,23,42,0.09)] ring-1 ring-slate-200/80 ${className}`}>
      <button type="button" aria-label="Trang trước" disabled={disabled || current <= 1} onClick={() => onChange(current - 1)} className={arrow}>
        <ChevronLeft aria-hidden="true" className="h-4 w-4" />
      </button>
      <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
      <div ref={trackRef} className="relative flex min-w-0 items-center">
        {blob && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 rounded-full bg-emerald-700 shadow-[0_4px_12px_rgba(4,120,87,0.35)] motion-reduce:!transition-none"
            style={{ left: blob.left, right: blob.right, transition }}
          />
        )}
        {items.map((item, index) => item === "gap" ? (
          <span key={`gap-${index}`} aria-hidden="true" className="grid h-8 w-7 shrink-0 place-items-center text-xs text-slate-400">…</span>
        ) : (
          <button
            key={item}
            ref={(element) => { if (element) buttonRefs.current.set(item, element); else buttonRefs.current.delete(item); }}
            type="button"
            aria-label={`Trang ${item}`}
            aria-current={item === current ? "page" : undefined}
            disabled={disabled}
            onClick={() => item !== current && onChange(item)}
            className={`relative z-10 grid h-8 min-w-8 shrink-0 place-items-center rounded-full px-2 text-xs font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 disabled:cursor-not-allowed ${item === current ? "cursor-default text-white" : "cursor-pointer text-slate-600 hover:text-emerald-700"}`}
          >
            {item}
          </button>
        ))}
      </div>
      <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
      <button type="button" aria-label="Trang sau" disabled={disabled || current >= count} onClick={() => onChange(current + 1)} className={arrow}>
        <ChevronRight aria-hidden="true" className="h-4 w-4" />
      </button>
    </nav>
  );
}

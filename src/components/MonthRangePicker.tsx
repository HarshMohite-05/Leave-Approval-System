'use client';

import React from 'react';
import { addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns';
import { CalendarRange } from 'lucide-react';

/** Inclusive month range as 'yyyy-MM' strings; null means all time. */
export type MonthRange = { from: string; to: string } | null;

const key = (d: Date) => format(d, 'yyyy-MM');
const parseMonth = (m: string) => parseISO(`${m}-01`);

export function monthsAgo(n: number): MonthRange {
  const now = new Date();
  return { from: key(addMonths(now, -n)), to: key(now) };
}

export const thisMonth = (): MonthRange => ({ from: key(new Date()), to: key(new Date()) });

/** First and last calendar day of the range, or null for all time. */
export function rangeBounds(r: MonthRange): { from: Date; to: Date; fromStr: string; toStr: string } | null {
  if (!r) return null;
  const from = startOfMonth(parseMonth(r.from));
  const to = endOfMonth(parseMonth(r.to));
  return { from, to, fromStr: format(from, 'yyyy-MM-dd'), toStr: format(to, 'yyyy-MM-dd') };
}

/** Number of months in the range (1 for a single month). */
export function rangeMonths(r: Exclude<MonthRange, null>): number {
  const a = parseMonth(r.from);
  const b = parseMonth(r.to);
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1;
}

/** "Nov 2026", "Oct – Nov 2026", "Dec 2025 – Feb 2026", "All time" */
export function rangeLabel(r: MonthRange): string {
  if (!r) return 'All time';
  const a = parseMonth(r.from);
  const b = parseMonth(r.to);
  if (r.from === r.to) return format(a, 'MMMM yyyy');
  if (a.getFullYear() === b.getFullYear()) return `${format(a, 'MMM')} – ${format(b, 'MMM yyyy')}`;
  return `${format(a, 'MMM yyyy')} – ${format(b, 'MMM yyyy')}`;
}

interface MonthRangePickerProps {
  value: MonthRange;
  onChange: (r: MonthRange) => void;
  className?: string;
}

export default function MonthRangePicker({ value, onChange, className = '' }: MonthRangePickerProps) {

  // Editing one end keeps the range valid: a From after To pulls To along, and vice versa.
  const setFrom = (m: string) => {
    if (!m) return;
    const to = value?.to && value.to >= m ? value.to : m;
    onChange({ from: m, to });
  };
  const setTo = (m: string) => {
    if (!m) return;
    const from = value?.from && value.from <= m ? value.from : m;
    onChange({ from, to: m });
  };

  const input =
    'h-10 w-full min-w-0 px-2 rounded-lg border border-desk-line bg-white text-sm font-semibold text-desk-ink focus:outline-none focus:ring-2 focus:ring-desk-teal/40';
  const caption = 'block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1';

  return (
    <div className={`flex items-end gap-2 w-full sm:w-auto ${className}`}>
      <CalendarRange className="hidden sm:block w-4 h-4 mb-3 text-desk-teal flex-shrink-0" aria-hidden />
      <label className="flex-1 min-w-0 sm:w-44 sm:flex-none" htmlFor="range-from">
        <span className={caption}>From</span>
        <input id="range-from" type="month" value={value?.from ?? ''} onChange={(e) => setFrom(e.target.value)} className={input} />
      </label>
      <label className="flex-1 min-w-0 sm:w-44 sm:flex-none" htmlFor="range-to">
        <span className={caption}>To</span>
        <input id="range-to" type="month" value={value?.to ?? ''} min={value?.from} onChange={(e) => setTo(e.target.value)} className={input} />
      </label>
    </div>
  );
}

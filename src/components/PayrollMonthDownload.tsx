'use client';

import React, { useState } from 'react';
import { addMonths, format, parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';

/** Month picker + download link for /api/reports/payroll?month=yyyy-MM */
export default function PayrollMonthDownload({ buttonClassName = '' }: { buttonClassName?: string }) {
  const [month, setMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const shift = (n: number) => setMonth((m) => format(addMonths(parseISO(`${m}-01`), n), 'yyyy-MM'));
  const label = format(parseISO(`${month}-01`), 'MMMM yyyy');
  const arrow =
    'h-10 w-10 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50';

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className={arrow}>
          <ChevronLeft className="w-4 h-4" />
        </button>
        <label className="sr-only" htmlFor="payroll-month">Payroll month</label>
        <input
          id="payroll-month"
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="h-10 flex-1 min-w-0 px-3 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-desk-teal/40"
        />
        <button type="button" onClick={() => shift(1)} aria-label="Next month" className={arrow}>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
      <a
        href={`/api/reports/payroll?month=${month}`}
        className={`w-full py-3 px-4 rounded-xl text-white font-bold text-xs flex items-center justify-center gap-2 transition-all ${buttonClassName}`}
      >
        <Download className="w-4 h-4" /> Download {label} payroll CSV
      </a>
    </div>
  );
}

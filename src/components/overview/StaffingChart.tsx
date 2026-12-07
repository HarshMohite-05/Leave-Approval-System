'use client';

import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { LeaveRequest, Holiday } from '@/lib/types';
import { holidaySetOf, leaveDaysByDate, workingDaysOfMonth, ymd } from '@/lib/leave-calendar';

interface StaffingChartProps {
  month: Date;
  leaves: LeaveRequest[];
  holidays: Holiday[];
  headcount: number;
  staffIds: Set<string>;
}

export default function StaffingChart({ month, leaves, holidays, headcount, staffIds }: StaffingChartProps) {
  const [hover, setHover] = useState<number | null>(null);

  const weeks = useMemo(() => {
    const hs = holidaySetOf(holidays);
    const out = leaveDaysByDate(
      leaves.filter((l) => l.status === 'APPROVED' && staffIds.has(l.employee_id)),
      month,
      hs
    );
    const days = workingDaysOfMonth(month, hs);
    // Group working days by calendar week row (Sun–Sat), matching the team calendar
    const groups: Date[][] = [];
    let lastWeekStart = '';
    for (const d of days) {
      const ws = new Date(d);
      ws.setDate(d.getDate() - d.getDay());
      const k = ymd(ws);
      if (k !== lastWeekStart) {
        groups.push([]);
        lastWeekStart = k;
      }
      groups[groups.length - 1].push(d);
    }
    return groups.map((g, i) => {
      const perDay = g.map((d) => {
        const absent = (out.get(ymd(d)) || []).reduce((s, x) => s + x.weight, 0);
        return Math.max(0, headcount - absent);
      });
      const avg = perDay.reduce((s, x) => s + x, 0) / perDay.length;
      return {
        label: `W${i + 1}`,
        range: `${format(g[0], 'd MMM')}${g.length > 1 ? ` – ${format(g[g.length - 1], 'd MMM')}` : ''}`,
        avg,
        min: Math.min(...perDay),
        days: g.length,
      };
    });
  }, [month, leaves, holidays, headcount, staffIds]);

  // Nice y-axis: 5 steps up to at least headcount
  const step = Math.max(1, Math.ceil(Math.max(headcount, 1) / 5));
  const yMax = step * 5;
  const ticks = [0, 1, 2, 3, 4, 5].map((i) => i * step);
  const H = 160;
  const fmt = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));

  return (
    <section className="rounded-2xl border border-desk-line bg-white p-5 sm:p-6 h-full">
      <h2 className="text-2xl font-bold text-desk-ink">Monthly staffing</h2>
      <p className="text-base text-slate-600 mb-4">
        Average daily employees working ({format(month, 'MMMM')}) · of {headcount} staff
      </p>

      <div className="flex gap-2">
        {/* Y axis */}
        <div className="relative w-6 text-right text-xs text-slate-500" style={{ height: H }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: H - (t / yMax) * H }}>
              {t}
            </span>
          ))}
        </div>

        {/* Plot */}
        <div className="relative flex-1" style={{ height: H }}>
          {ticks.map((t) => (
            <div key={t} className="absolute left-0 right-0 border-t border-desk-line/80" style={{ top: H - (t / yMax) * H }} />
          ))}
          <div className="absolute inset-0 flex items-end justify-around gap-3 px-2 sm:px-4">
            {weeks.map((w, i) => (
              <div
                key={w.label}
                className="relative flex-1 max-w-[96px] h-full flex items-end"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(hover === i ? null : i)}
              >
                <div
                  className={`w-full rounded-t-[4px] bg-desk-teal transition-opacity flex justify-center ${hover !== null && hover !== i ? 'opacity-70' : ''}`}
                  style={{ height: (w.avg / yMax) * H }}
                >
                  {w.avg / yMax > 0.15 && <span className="mt-2 text-white text-lg font-bold">{fmt(Math.round(w.avg * 10) / 10)}</span>}
                </div>
                {hover === i && (
                  <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-10 w-40 rounded-lg bg-desk-ink text-white text-xs p-2.5 shadow-xl pointer-events-none">
                    <p className="font-semibold">{w.label} · {w.range}</p>
                    <p>Avg working: {fmt(Math.round(w.avg * 10) / 10)} of {headcount}</p>
                    <p>Lowest day: {fmt(w.min)}</p>
                    <p>{w.days} working day{w.days === 1 ? '' : 's'}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* X axis */}
      <div className="flex gap-2 mt-2">
        <div className="w-6" />
        <div className="flex-1 flex justify-around gap-3 px-2 sm:px-4">
          {weeks.map((w) => (
            <span key={w.label} className="flex-1 max-w-[96px] text-center text-sm text-slate-700">{w.label}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

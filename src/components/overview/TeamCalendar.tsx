'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { addDays, addMonths, endOfMonth, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns';
import { LeaveRequest, Holiday, User } from '@/lib/types';
import { holidaySetOf, leaveDaysByDate, ymd, fmtDays, fmtRange, LEAVE_TYPE_LABEL, LeaveDay } from '@/lib/leave-calendar';
import { ChevronLeft, ChevronRight, CalendarDays, X, Users, Clock, PartyPopper, Wrench } from 'lucide-react';

interface TeamCalendarProps {
  month: Date;
  leaves: LeaveRequest[];
  holidays: Holiday[];
  /** Active staff, used for "x of N working" on the selected day. Optional. */
  employees?: User[];
  /** Keep the page's month in step when the calendar's own arrows are used. */
  onMonthChange?: (m: Date) => void;
  title?: string;
  className?: string;
  /** Controlled selected day (yyyy-MM-dd). Leave undefined to let the calendar manage it. */
  selected?: string | null;
  onSelect?: (day: string | null) => void;
  /** Buttons shown next to each person in the day insight (approve, call, …). */
  renderLeaveActions?: (leave: LeaveRequest, isPending: boolean) => React.ReactNode;
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const firstName = (n: string) => n.split(' ')[0];
const initialsOf = (n: string) =>
  n
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export default function TeamCalendar({ month: monthProp, leaves, holidays, employees, onMonthChange, title = 'Team calendar', className = '', selected: selectedProp, onSelect, renderLeaveActions }: TeamCalendarProps) {
  const [month, setMonthState] = useState(() => startOfMonth(monthProp));
  const [selectedInternal, setSelectedInternal] = useState<string | null>(null);
  const controlled = selectedProp !== undefined;
  const selected = controlled ? selectedProp : selectedInternal;
  const setSelected = (v: string | null | ((s: string | null) => string | null)) => {
    const next = typeof v === 'function' ? v(selected) : v;
    if (controlled) onSelect?.(next);
    else setSelectedInternal(next);
  };

  // Follow the page's month picker when it changes.
  useEffect(() => setMonthState(startOfMonth(monthProp)), [monthProp]);
  // A selected day belongs to the month it was picked in.
  useEffect(() => {
    if (!controlled) setSelectedInternal((s) => (s && s.startsWith(format(month, 'yyyy-MM')) ? s : null));
  }, [month, controlled]);

  const setMonth = (m: Date) => {
    const v = startOfMonth(m);
    setMonthState(v);
    onMonthChange?.(v);
  };

  const data = useMemo(() => {
    const hs = holidaySetOf(holidays);
    const approved = leaveDaysByDate(leaves.filter((l) => l.status === 'APPROVED'), month, hs);
    const pending = leaveDaysByDate(leaves.filter((l) => l.status === 'PENDING'), month, hs);
    const holidayNames = new Map(holidays.map((h) => [h.date.split('T')[0], h.name]));
    const first = startOfWeek(startOfMonth(month));
    const last = endOfMonth(month);
    const cells: Date[] = [];
    for (let d = first; d <= last || cells.length % 7 !== 0; d = addDays(d, 1)) cells.push(d);
    let leaveDays = 0;
    approved.forEach((list) => list.forEach((x) => (leaveDays += x.weight)));
    const people = new Set<string>();
    approved.forEach((list) => list.forEach((x) => people.add(x.leave.employee_id)));
    return { approved, pending, holidayNames, cells, leaveDays, people: people.size, pendingCount: new Set(Array.from(pending.values()).flat().map((x) => x.leave.id)).size };
  }, [month, leaves, holidays]);

  const todayKey = ymd(new Date());
  const monthKey = format(month, 'yyyy-MM');
  const staff = (employees || []).filter((e) => e.status === 'ACTIVE' && e.role !== 'DIRECTOR');

  // Insight panel for the clicked day
  const insight = useMemo(() => {
    if (!selected) return null;
    const out = data.approved.get(selected) || [];
    const waiting = data.pending.get(selected) || [];
    const holiday = data.holidayNames.get(selected);
    const date = new Date(selected + 'T00:00:00');
    const absent = out.reduce((s, x) => s + x.weight, 0);
    const techs = staff.filter((e) => e.designation.toLowerCase().includes('technician'));
    const techsOut = new Set(out.filter((x) => x.weight === 1).map((x) => x.leave.employee_id));
    const techsIn = techs.filter((t) => !techsOut.has(t.employee_id)).length;
    const awayIds = new Set(out.filter((x) => x.weight === 1).map((x) => x.leave.employee_id));
    const present = staff.filter((e) => !awayIds.has(e.employee_id));
    return { out, waiting, holiday, date, absent, isSunday: date.getDay() === 0, techs, techsIn, present };
  }, [selected, data, staff]);

  const leaveLine = (x: LeaveDay, pendingRow = false) => (
    <li key={x.leave.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 py-2 border-b border-desk-line/70 last:border-0">
      <span
        className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0 ${
          pendingRow ? 'bg-amber-100 text-amber-800' : 'bg-desk-teal text-white'
        }`}
      >
        {initialsOf(x.leave.employee_name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-desk-ink truncate">{x.leave.employee_name}</p>
        <p className="text-xs text-slate-500 truncate">
          {x.leave.designation} · {LEAVE_TYPE_LABEL[x.leave.leave_type]}
          {x.weight === 0.5 ? ` · ${x.leave.half_day_period === 'SECOND_HALF' ? 'second' : 'first'} half` : ''}
        </p>
      </div>
      <div className="text-right flex-shrink-0">
        <p className="text-xs font-semibold text-desk-ink">{fmtRange(x.leave.start_date, x.leave.end_date)}</p>
        <p className={`text-[11px] ${pendingRow ? 'text-amber-700 font-semibold' : 'text-slate-500'}`}>
          {pendingRow ? 'Awaiting approval' : `${fmtDays(Number(x.leave.total_days))} day${Number(x.leave.total_days) === 1 ? '' : 's'} total`}
        </p>
      </div>
      {renderLeaveActions && <div className="flex items-center gap-1.5 flex-shrink-0">{renderLeaveActions(x.leave, pendingRow)}</div>}
    </li>
  );

  return (
    <section className={`rounded-2xl border border-desk-line bg-white p-4 sm:p-6 ${className}`}>
      {/* Header: title + month switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-desk-ink flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-desk-teal" /> {title}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {data.people
              ? `${data.people} ${data.people === 1 ? 'person' : 'people'} on leave · ${fmtDays(data.leaveDays)} leave day${data.leaveDays === 1 ? '' : 's'}`
              : 'No approved leave this month'}
            {data.pendingCount ? ` · ${data.pendingCount} pending` : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setMonth(addMonths(month, -1))}
            aria-label="Previous month"
            className="h-9 w-9 flex items-center justify-center rounded-lg border border-desk-line text-desk-ink hover:bg-desk-sand"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="month"
            value={monthKey}
            onChange={(e) => e.target.value && setMonth(new Date(e.target.value + '-01T00:00:00'))}
            aria-label="Choose month"
            className="h-9 px-2 rounded-lg border border-desk-line text-sm font-semibold text-desk-ink bg-white focus:outline-none focus:ring-2 focus:ring-desk-teal/40"
          />
          <button
            onClick={() => setMonth(addMonths(month, 1))}
            aria-label="Next month"
            className="h-9 w-9 flex items-center justify-center rounded-lg border border-desk-line text-desk-ink hover:bg-desk-sand"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {!isSameMonth(month, new Date()) && (
            <button onClick={() => setMonth(new Date())} className="h-9 px-3 rounded-lg text-sm font-semibold text-desk-teal hover:bg-desk-tealSoft">
              Today
            </button>
          )}
        </div>
      </div>

      {/* Insight for the clicked day — sits above the calendar */}
      {insight && selected && (
        <div className="mb-4 rounded-xl border border-desk-teal/30 bg-desk-tealSoft/60 p-4" aria-live="polite">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-desk-teal">Day insight</p>
              <p className="text-lg font-bold text-desk-ink">{format(insight.date, 'EEEE, d MMMM yyyy')}</p>
            </div>
            <button onClick={() => setSelected(null)} aria-label="Close day insight" className="p-1.5 rounded-lg text-slate-500 hover:bg-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-lg bg-white px-3 py-2">
              <p className="text-[11px] text-slate-500 flex items-center gap-1"><Users className="w-3.5 h-3.5" /> On leave</p>
              <p className="text-xl font-extrabold text-desk-ink tabular-nums">{fmtDays(insight.absent)}</p>
            </div>
            <div className="rounded-lg bg-white px-3 py-2">
              <p className="text-[11px] text-slate-500 flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Working</p>
              <p className="text-xl font-extrabold text-desk-ink tabular-nums">
                {insight.holiday || insight.isSunday ? '—' : staff.length ? `${fmtDays(Math.max(0, staff.length - insight.absent))}/${staff.length}` : '—'}
              </p>
            </div>
            <div className="rounded-lg bg-white px-3 py-2">
              <p className="text-[11px] text-slate-500 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Pending</p>
              <p className={`text-xl font-extrabold tabular-nums ${insight.waiting.length ? 'text-amber-600' : 'text-desk-ink'}`}>{insight.waiting.length}</p>
            </div>
            <div className="rounded-lg bg-white px-3 py-2">
              <p className="text-[11px] text-slate-500 flex items-center gap-1"><Wrench className="w-3.5 h-3.5" /> Technicians in</p>
              <p className={`text-xl font-extrabold tabular-nums ${insight.techs.length && insight.techsIn === 0 && !insight.holiday && !insight.isSunday ? 'text-rose-600' : 'text-desk-ink'}`}>
                {insight.techs.length && !insight.holiday && !insight.isSunday ? `${insight.techsIn}/${insight.techs.length}` : '—'}
              </p>
            </div>
          </div>

          {insight.holiday && (
            <p className="mt-3 text-sm text-amber-800 flex items-center gap-1.5">
              <PartyPopper className="w-4 h-4" /> Company holiday: <strong>{insight.holiday}</strong>
            </p>
          )}
          {insight.isSunday && !insight.holiday && <p className="mt-3 text-sm text-slate-500">Sunday — weekly off.</p>}
          {insight.techs.length > 0 && insight.techsIn === 0 && !insight.holiday && !insight.isSunday && (
            <p className="mt-3 text-sm font-semibold text-rose-700">No technician is available on this day.</p>
          )}

          {!insight.holiday && !insight.isSunday && insight.present.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold text-emerald-700 mb-1.5">Present ({fmtDays(Math.max(0, staff.length - insight.absent))})</p>
              <div className="flex flex-wrap gap-1.5">
                {insight.present.map((e) => {
                  const half = insight.out.find((x) => x.leave.employee_id === e.employee_id);
                  return (
                    <span key={e.id} className="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-xs font-medium text-desk-ink">
                      {e.name}
                      <span className="text-slate-500"> · {e.designation}</span>
                      {half && <span className="text-amber-700 font-semibold"> · half day</span>}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
          {insight.out.length + insight.waiting.length > 0 && (
            <p className="mt-3 text-xs font-semibold text-rose-700">Absent / requested</p>
          )}
          {insight.out.length + insight.waiting.length > 0 ? (
            <ul className="mt-3 rounded-lg bg-white px-3">
              {insight.out.map((x) => leaveLine(x))}
              {insight.waiting.map((x) => leaveLine(x, true))}
            </ul>
          ) : (
            !insight.holiday && !insight.isSunday && <p className="mt-3 text-sm text-slate-600">Everyone is in — no leave on this day.</p>
          )}
        </div>
      )}

      {/* Month grid */}
      <div className="rounded-xl border border-desk-line overflow-hidden">
        <div className="grid grid-cols-7 bg-desk-sand text-center text-xs sm:text-sm font-semibold text-desk-ink">
          {DOW.map((d) => (
            <div key={d} className={`py-2 ${d === 'Sun' ? 'text-slate-400' : ''}`}>
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {data.cells.map((d, i) => {
            const key = ymd(d);
            const inMonth = key.startsWith(monthKey);
            const border = `border-t border-desk-line/70 ${i % 7 !== 6 ? 'border-r' : ''}`;
            if (!inMonth)
              return (
                <div key={i} className={`min-h-[64px] sm:min-h-[104px] p-1.5 bg-slate-50/60 text-xs text-slate-300 ${border}`}>
                  {d.getDate()}
                </div>
              );
            const out = data.approved.get(key) || [];
            const waiting = data.pending.get(key) || [];
            const holiday = data.holidayNames.get(key);
            const isSun = d.getDay() === 0;
            const isSel = selected === key;
            const all = [...out.map((x) => ({ x, pending: false })), ...waiting.map((x) => ({ x, pending: true }))];
            const shown = all.slice(0, staff.length ? 1 : 2);
            return (
              <button
                key={i}
                onClick={() => setSelected(isSel ? null : key)}
                aria-pressed={isSel}
                aria-label={`${format(d, 'EEEE d MMMM')}: ${holiday ? `holiday, ${holiday}` : all.length ? `${out.length} on leave, ${waiting.length} pending` : 'no leave'}`}
                className={`relative min-h-[64px] sm:min-h-[104px] p-1.5 text-left align-top flex flex-col gap-1 transition-colors ${border} ${
                  isSel
                    ? 'bg-desk-tealSoft ring-2 ring-inset ring-desk-teal'
                    : holiday
                    ? 'bg-amber-50 hover:bg-amber-100/70'
                    : out.length
                    ? 'bg-blue-50/70 hover:bg-blue-100/70'
                    : isSun
                    ? 'bg-slate-50 hover:bg-desk-sand'
                    : 'hover:bg-desk-sand'
                }`}
              >
                <span
                  className={`text-xs sm:text-sm tabular-nums w-6 h-6 flex items-center justify-center rounded-full ${
                    key === todayKey ? 'bg-desk-teal text-white font-bold' : isSun ? 'text-slate-400' : 'text-desk-ink font-medium'
                  }`}
                >
                  {d.getDate()}
                </span>
                {holiday && <span className="hidden sm:block text-[10px] leading-tight font-semibold text-amber-800 truncate">{holiday}</span>}
                {/* Present / absent counts on working days */}
                {staff.length > 0 && !holiday && !isSun && (() => {
                  const away = out.reduce((s, x) => s + x.weight, 0);
                  return (
                    <span className="flex flex-col leading-tight text-[10px] sm:text-[11px] font-semibold tabular-nums">
                      <span className="text-emerald-700">
                        {fmtDays(Math.max(0, staff.length - away))}
                        <span className="hidden sm:inline font-medium"> present</span>
                        <span className="sm:hidden">P</span>
                      </span>
                      <span className={away > 0 ? 'text-rose-600' : 'text-slate-400'}>
                        {fmtDays(away)}
                        <span className="hidden sm:inline font-medium"> absent</span>
                        <span className="sm:hidden">A</span>
                      </span>
                    </span>
                  );
                })()}
                {/* Names on larger screens */}
                <span className="hidden sm:flex flex-col gap-0.5 w-full">
                  {shown.map(({ x, pending }) => (
                    <span
                      key={x.leave.id}
                      className={`block truncate rounded px-1.5 py-[1px] text-[10.5px] font-semibold ${
                        pending ? 'bg-amber-100 text-amber-800 border border-dashed border-amber-300' : 'bg-desk-teal text-white'
                      }`}
                    >
                      {firstName(x.leave.employee_name)}
                      {x.weight === 0.5 ? ' ½' : ''}
                    </span>
                  ))}
                  {all.length > shown.length && <span className="text-[10px] font-semibold text-desk-teal">+{all.length - shown.length} more</span>}
                </span>
                {/* Dots on phones */}
                {all.length > 0 && !staff.length && (
                  <span className="sm:hidden flex gap-0.5 flex-wrap">
                    {all.slice(0, 3).map(({ x, pending }) => (
                      <span key={x.leave.id} className={`w-1.5 h-1.5 rounded-full ${pending ? 'bg-amber-500' : 'bg-desk-teal'}`} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="text-slate-500">Click a day for who is present and absent.</span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5"><span className="w-4 h-3 rounded-sm bg-desk-teal" /> Approved leave</span>
          <span className="flex items-center gap-1.5"><span className="w-4 h-3 rounded-sm bg-amber-100 border border-dashed border-amber-300" /> Pending</span>
          <span className="flex items-center gap-1.5"><span className="w-4 h-3 rounded-sm bg-amber-50 border border-amber-200" /> Holiday</span>
        </span>
      </div>
    </section>
  );
}

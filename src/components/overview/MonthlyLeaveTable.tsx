'use client';

import React, { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { addMonths, eachDayOfInterval, endOfMonth, format, isSameMonth, startOfMonth } from 'date-fns';
import { User, LeaveRequest, Holiday, LeaveBalance } from '@/lib/types';
import { holidaySetOf, leaveDaysByDate, workingDaysOfMonth, fmtDays, ymd, LEAVE_TYPE_LABEL, LeaveDay } from '@/lib/leave-calendar';
import { Download, ChevronDown, ChevronLeft, ChevronRight, CalendarX2 } from 'lucide-react';

type Employee = User & { balance?: LeaveBalance | null };

interface MonthlyLeaveTableProps {
  month: Date;
  leaves: LeaveRequest[];
  employees: Employee[];
  holidays: Holiday[];
  /** Keep the page's month in step when this table's own arrows are used. */
  onMonthChange?: (m: Date) => void;
}

interface Row {
  emp: Employee;
  scheduled: number;
  paid: number;
  unpaid: number;
  worked: number;
  /** (paid + unpaid leave days) ÷ scheduled working days */
  rate: number;
  absences: LeaveDay[];
  pending: LeaveDay[];
}

const fmtPct = (r: number) => `${(r * 100).toFixed(r > 0 && r < 0.1 ? 1 : 0)}%`;
const rateTone = (r: number) => (r >= 0.2 ? 'text-rose-700' : r >= 0.1 ? 'text-amber-700' : 'text-desk-ink');
const rateBar = (r: number) => (r >= 0.2 ? 'bg-rose-500' : r >= 0.1 ? 'bg-amber-500' : 'bg-desk-teal');

const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const dayLabel = (d: LeaveDay) =>
  `${format(new Date(d.date + 'T00:00:00'), 'd MMM')} (${LEAVE_TYPE_LABEL[d.leave.leave_type]}${d.weight === 0.5 ? `, ${d.leave.half_day_period === 'SECOND_HALF' ? '2nd' : '1st'} half` : ''})`;

export default function MonthlyLeaveTable({ month: monthProp, leaves, employees, holidays, onMonthChange }: MonthlyLeaveTableProps) {
  const [month, setMonthState] = useState(() => startOfMonth(monthProp));
  const [filter, setFilter] = useState('ALL');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMonthState(startOfMonth(monthProp)), [monthProp]);
  useEffect(() => {
    if (!menu) return;
    const h = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [menu]);

  const setMonth = (m: Date) => {
    const v = startOfMonth(m);
    setMonthState(v);
    onMonthChange?.(v);
  };

  const { rows, monthDays, holidaySet } = useMemo(() => {
    const hs = holidaySetOf(holidays);
    const scheduled = workingDaysOfMonth(month, hs).length;
    const approvedByDate = leaveDaysByDate(leaves.filter((l) => l.status === 'APPROVED'), month, hs);
    const pendingByDate = leaveDaysByDate(leaves.filter((l) => l.status === 'PENDING'), month, hs);
    const absences = new Map<string, LeaveDay[]>();
    const pending = new Map<string, LeaveDay[]>();
    approvedByDate.forEach((list) => list.forEach((d) => absences.set(d.leave.employee_id, [...(absences.get(d.leave.employee_id) || []), d])));
    pendingByDate.forEach((list) => list.forEach((d) => pending.set(d.leave.employee_id, [...(pending.get(d.leave.employee_id) || []), d])));
    const rows: Row[] = employees
      .filter((e) => e.status === 'ACTIVE')
      .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'DIRECTOR' ? 1 : b.role === 'DIRECTOR' ? -1 : 0))
      .map((e) => {
        const abs = (absences.get(e.employee_id) || []).sort((x, y) => x.date.localeCompare(y.date));
        const p = abs.filter((d) => d.leave.leave_type !== 'UNPAID').reduce((s, d) => s + d.weight, 0);
        const u = abs.filter((d) => d.leave.leave_type === 'UNPAID').reduce((s, d) => s + d.weight, 0);
        return {
          emp: e,
          scheduled,
          paid: p,
          unpaid: u,
          worked: Math.max(0, scheduled - p - u),
          rate: scheduled ? (p + u) / scheduled : 0,
          absences: abs,
          pending: (pending.get(e.employee_id) || []).sort((x, y) => x.date.localeCompare(y.date)),
        };
      });
    return { rows, monthDays: eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) }), holidaySet: hs };
  }, [month, leaves, employees, holidays]);

  const visible = filter === 'ALL' ? rows : rows.filter((r) => r.emp.employee_id === filter);
  const allPicked = visible.length > 0 && visible.every((r) => picked.has(r.emp.employee_id));

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const download = (chosen: Row[], suffix: string) => {
    if (!chosen.length) return;
    const header = [
      'Month', 'Employee ID', 'Name', 'Designation', 'Scheduled days', 'Days worked', 'Paid leave', 'Unpaid leave (LOP)', 'Absence rate',
      'Absent dates', 'Casual used / allocated', 'Sick used / allocated', 'Comp-off used / allocated',
    ];
    const lines = chosen.map((r) => {
      const b = r.emp.balance;
      return [
        format(month, 'yyyy-MM'), r.emp.employee_id, r.emp.name, r.emp.designation, r.scheduled, r.worked, r.paid, r.unpaid, fmtPct(r.rate),
        r.absences.map(dayLabel).join('; ') || 'None',
        b ? `${b.cl_used} / ${b.cl_allocated}` : '', b ? `${b.sl_used} / ${b.sl_allocated}` : '', b ? `${b.co_used} / ${b.co_allocated}` : '',
      ].map(esc).join(',');
    });
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll-${format(month, 'yyyy-MM')}-${suffix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setMenu(false);
  };
  const slug = (r: Row) => `${r.emp.employee_id}-${r.emp.name.split(' ')[0].toLowerCase()}`;
  const selectedRows = rows.filter((r) => picked.has(r.emp.employee_id));
  const teamRate = visible.length && visible[0].scheduled
    ? visible.reduce((s, r) => s + r.paid + r.unpaid, 0) / (visible.length * visible[0].scheduled)
    : 0;

  const renderDetail = (r: Row) => {
    const absentDates = new Map(r.absences.map((d) => [d.date, d]));
    const pendingDates = new Map(r.pending.map((d) => [d.date, d]));
    return (
      <>
    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
      <p className="font-semibold text-desk-ink">
        {r.emp.name.split(' ')[0]}&rsquo;s attendance · {format(month, 'MMMM yyyy')}
        <span className={`ml-2 text-sm font-normal ${rateTone(r.rate)}`}>
          {fmtPct(r.rate)} absent ({fmtDays(r.paid + r.unpaid)} of {r.scheduled} days)
        </span>
      </p>
      <button
        onClick={() => download([r], slug(r))}
        className="h-9 px-3 rounded-lg border border-desk-teal text-desk-teal text-sm font-semibold flex items-center gap-1.5 hover:bg-white"
      >
        <Download className="w-4 h-4" /> Download {r.emp.name.split(' ')[0]}&rsquo;s payroll
      </button>
    </div>

    {/* Day strip: every day of the month */}
    <div className="grid grid-cols-7 sm:grid-cols-[repeat(16,minmax(0,1fr))] lg:grid-cols-[repeat(31,minmax(0,1fr))] gap-1 mb-3">
      {monthDays.map((d) => {
        const k = ymd(d);
        const off = d.getDay() === 0 || holidaySet.has(k);
        const a = absentDates.get(k);
        const p = pendingDates.get(k);
        const title = a ? `Absent — ${dayLabel(a)}` : p ? `Pending — ${dayLabel(p)}` : off ? 'Off (Sunday / holiday)' : 'Present';
        return (
          <div
            key={k}
            title={`${format(d, 'EEE d MMM')}: ${title}`}
            className={`h-10 rounded-md flex flex-col items-center justify-center text-[11px] leading-tight tabular-nums ${
              a
                ? a.leave.leave_type === 'UNPAID'
                  ? 'bg-rose-600 text-white font-bold'
                  : 'bg-desk-teal text-white font-bold'
                : p
                ? 'bg-amber-100 text-amber-900 border border-dashed border-amber-400'
                : off
                ? 'bg-slate-100 text-slate-400'
                : 'bg-white text-desk-ink border border-desk-line'
            }`}
          >
            <span className="text-[9px] opacity-70">{format(d, 'EEEEE')}</span>
            {d.getDate()}
            {a?.weight === 0.5 && <span className="sr-only">half day</span>}
          </div>
        );
      })}
    </div>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 mb-3">
      <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-desk-teal" /> Paid leave</span>
      <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-rose-600" /> Unpaid leave</span>
      <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-amber-100 border border-dashed border-amber-400" /> Pending</span>
      <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-slate-100" /> Sunday / holiday</span>
      <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-white border border-desk-line" /> Present</span>
    </div>

    {r.absences.length === 0 && r.pending.length === 0 ? (
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <CalendarX2 className="w-4 h-4 text-desk-teal" /> No absences this month — present on all {r.scheduled} working days.
      </p>
    ) : (
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {r.absences.map((d) => (
          <li key={d.date + d.leave.id} className="rounded-lg bg-white border border-desk-line px-3 py-2">
            <p className="font-semibold text-desk-ink">{format(new Date(d.date + 'T00:00:00'), 'EEEE, d MMM')}</p>
            <p className={`text-xs ${d.leave.leave_type === 'UNPAID' ? 'text-rose-700 font-semibold' : 'text-slate-600'}`}>
              Absent · {LEAVE_TYPE_LABEL[d.leave.leave_type]}
              {d.weight === 0.5 ? ` · ${d.leave.half_day_period === 'SECOND_HALF' ? 'second' : 'first'} half` : ' · full day'}
            </p>
            {d.leave.reason && <p className="text-xs text-slate-500 truncate">“{d.leave.reason}”</p>}
          </li>
        ))}
        {r.pending.map((d) => (
          <li key={'p' + d.date + d.leave.id} className="rounded-lg bg-amber-50 border border-dashed border-amber-300 px-3 py-2">
            <p className="font-semibold text-desk-ink">{format(new Date(d.date + 'T00:00:00'), 'EEEE, d MMM')}</p>
            <p className="text-xs text-amber-800 font-semibold">Pending approval · {LEAVE_TYPE_LABEL[d.leave.leave_type]}</p>
          </li>
        ))}
      </ul>
    )}
      </>
    );
  };

  return (
    <section className="rounded-2xl border border-desk-line bg-white p-5 sm:p-6">
      <div className="flex flex-col xl:flex-row xl:items-center gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <h2 className="text-2xl font-bold text-desk-ink">Monthly leave history</h2>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setMonth(addMonths(month, -1))}
              aria-label="Previous month"
              className="h-10 w-10 flex items-center justify-center rounded-lg border border-desk-line text-desk-ink hover:bg-desk-sand"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="month"
              value={format(month, 'yyyy-MM')}
              onChange={(e) => e.target.value && setMonth(new Date(e.target.value + '-01T00:00:00'))}
              aria-label="Choose month"
              className="h-10 px-2 rounded-lg border border-desk-line text-sm font-semibold text-desk-ink bg-white focus:outline-none focus:ring-2 focus:ring-desk-teal/40"
            />
            <button
              onClick={() => setMonth(addMonths(month, 1))}
              aria-label="Next month"
              className="h-10 w-10 flex items-center justify-center rounded-lg border border-desk-line text-desk-ink hover:bg-desk-sand"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {!isSameMonth(month, new Date()) && (
              <button onClick={() => setMonth(new Date())} className="h-10 px-3 rounded-lg text-sm font-semibold text-desk-teal hover:bg-desk-tealSoft">
                This month
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative">
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setOpen(e.target.value === 'ALL' ? null : e.target.value);
              }}
              aria-label="Employee"
              className="appearance-none h-11 w-full sm:w-56 pl-4 pr-10 rounded-lg border border-desk-line bg-white text-[15px] text-desk-ink focus:outline-none focus:ring-2 focus:ring-desk-teal/40"
            >
              <option value="ALL">All employees</option>
              {rows.map((r) => (
                <option key={r.emp.id} value={r.emp.employee_id}>
                  {r.emp.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          </div>
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenu((v) => !v)}
              aria-expanded={menu}
              className="h-11 w-full px-5 rounded-lg bg-desk-teal hover:bg-desk-tealDark text-white font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4" /> Download payroll <ChevronDown className="w-4 h-4" />
            </button>
            {menu && (
              <div className="absolute right-0 top-full mt-2 z-20 w-72 max-h-80 overflow-y-auto rounded-xl border border-desk-line bg-white shadow-xl p-1.5">
                <button onClick={() => download(rows, 'all')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-desk-sand">
                  <p className="font-semibold text-desk-ink">All employees</p>
                  <p className="text-xs text-slate-500">{rows.length} people · {format(month, 'MMMM yyyy')}</p>
                </button>
                {selectedRows.length > 0 && (
                  <button onClick={() => download(selectedRows, 'selected')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-desk-sand">
                    <p className="font-semibold text-desk-ink">Selected ({selectedRows.length})</p>
                    <p className="text-xs text-slate-500 truncate">{selectedRows.map((r) => r.emp.name.split(' ')[0]).join(', ')}</p>
                  </button>
                )}
                <p className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">One employee</p>
                {rows.map((r) => (
                  <button key={r.emp.id} onClick={() => download([r], slug(r))} className="w-full flex items-center justify-between gap-2 text-left px-3 py-2 rounded-lg hover:bg-desk-sand">
                    <span className="text-sm text-desk-ink truncate">{r.emp.name}</span>
                    <span className="text-xs text-slate-500 flex-shrink-0">{fmtDays(r.paid + r.unpaid)} absent</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Phones: one card per employee */}
      <ul className="md:hidden space-y-2">
        {visible.map((r) => {
          const isOpen = open === r.emp.employee_id;
          return (
            <li key={r.emp.id} className={`rounded-xl border ${isOpen ? 'border-desk-teal/50 bg-desk-tealSoft/30' : 'border-desk-line'}`}>
              <div className="flex items-start gap-3 p-3">
                <input
                  type="checkbox"
                  checked={picked.has(r.emp.employee_id)}
                  onChange={() => toggle(r.emp.employee_id)}
                  aria-label={`Select ${r.emp.name}`}
                  className="mt-1 w-4 h-4 accent-desk-teal flex-shrink-0"
                />
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : r.emp.employee_id)}
                  aria-expanded={isOpen}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-desk-ink truncate">{r.emp.name}</p>
                      <p className="text-xs text-slate-500 truncate">{r.emp.designation} · {r.emp.employee_id}</p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span className={`tabular-nums font-bold ${rateTone(r.rate)}`}>{fmtPct(r.rate)}</span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180 text-desk-teal' : ''}`} />
                    </div>
                  </div>
                  <span className="block mt-2 h-1.5 rounded-full bg-desk-sand overflow-hidden">
                    <span className={`block h-full rounded-full ${rateBar(r.rate)}`} style={{ width: `${Math.min(100, r.rate * 100)}%` }} />
                  </span>
                  <dl className="mt-2 grid grid-cols-4 gap-1 text-center">
                    {[
                      ['Sched.', String(r.scheduled), ''],
                      ['Worked', fmtDays(r.worked), ''],
                      ['Paid', fmtDays(r.paid), ''],
                      ['Unpaid', fmtDays(r.unpaid), r.unpaid > 0 ? 'text-rose-700' : ''],
                    ].map(([k, v, tone]) => (
                      <div key={k} className="rounded-md bg-desk-cream py-1">
                        <dt className="text-[10px] uppercase tracking-wide text-slate-500">{k}</dt>
                        <dd className={`text-sm font-bold tabular-nums text-desk-ink ${tone}`}>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </button>
              </div>
              {isOpen && <div className="border-t border-desk-line px-3 py-3">{renderDetail(r)}</div>}
            </li>
          );
        })}
      </ul>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full min-w-[780px] text-[15px]">
          <thead>
            <tr className="bg-desk-sand text-desk-ink">
              <th className="w-12 px-4 py-2.5 text-left rounded-l-lg">
                <input
                  type="checkbox"
                  checked={allPicked}
                  onChange={() => setPicked(allPicked ? new Set() : new Set(visible.map((r) => r.emp.employee_id)))}
                  aria-label="Select all"
                  className="w-4 h-4 accent-desk-teal"
                />
              </th>
              <th className="px-3 py-2.5 text-left font-semibold">Employee</th>
              <th className="px-3 py-2.5 text-center font-semibold">Scheduled days</th>
              <th className="px-3 py-2.5 text-center font-semibold">Days worked</th>
              <th className="px-3 py-2.5 text-center font-semibold">Paid leave</th>
              <th className="px-3 py-2.5 text-center font-semibold">Unpaid leave</th>
              <th className="px-3 py-2.5 text-left font-semibold" title="Leave days (paid + unpaid) ÷ scheduled working days">
                Absence rate
              </th>
              <th className="w-10 rounded-r-lg" />
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const isOpen = open === r.emp.employee_id;
              return (
                <Fragment key={r.emp.id}>
                  <tr
                    onClick={() => setOpen(isOpen ? null : r.emp.employee_id)}
                    aria-expanded={isOpen}
                    className={`border-b border-desk-line/80 cursor-pointer transition-colors ${isOpen ? 'bg-desk-tealSoft/60' : 'hover:bg-desk-sand/60'}`}
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={picked.has(r.emp.employee_id)}
                        onChange={() => toggle(r.emp.employee_id)}
                        aria-label={`Select ${r.emp.name}`}
                        className="w-4 h-4 accent-desk-teal"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-desk-ink">{r.emp.name}</p>
                      <p className="text-xs text-slate-500">
                        {r.emp.designation} · {r.emp.employee_id}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-center tabular-nums">{r.scheduled}</td>
                    <td className="px-3 py-3 text-center tabular-nums">{fmtDays(r.worked)}</td>
                    <td className="px-3 py-3 text-center tabular-nums">{fmtDays(r.paid)}</td>
                    <td className={`px-3 py-3 text-center tabular-nums ${r.unpaid > 0 ? 'text-rose-700 font-semibold' : ''}`}>{fmtDays(r.unpaid)}</td>
                    <td className="px-3 py-3" title={`${fmtDays(r.paid + r.unpaid)} of ${r.scheduled} working days`}>
                      <div className="flex items-center gap-2">
                        <span className={`w-12 text-right tabular-nums font-semibold ${rateTone(r.rate)}`}>{fmtPct(r.rate)}</span>
                        <span className="hidden sm:block w-16 h-1.5 rounded-full bg-desk-sand overflow-hidden">
                          <span className={`block h-full rounded-full ${rateBar(r.rate)}`} style={{ width: `${Math.min(100, r.rate * 100)}%` }} />
                        </span>
                      </div>
                    </td>
                    <td className="pr-3 text-slate-400">
                      <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180 text-desk-teal' : ''}`} />
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-desk-line/80 bg-desk-tealSoft/30">
                      <td colSpan={8} className="px-4 sm:px-6 py-4">
                        {renderDetail(r)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-slate-700">
        {filter === 'ALL' ? 'Team' : 'Employee'} absence rate for {format(month, 'MMMM yyyy')}:{' '}
        <strong className={rateTone(teamRate)}>{fmtPct(teamRate)}</strong>
        <span className="text-slate-500"> · under 10% is healthy, 10–20% worth watching, 20%+ high</span>
      </p>
      <p className="mt-1 text-xs text-slate-500">
        Tap an employee to see the dates they were absent. Scheduled days exclude Sundays and company holidays; approved leave later in the month is counted as planned.
      </p>
    </section>
  );
}

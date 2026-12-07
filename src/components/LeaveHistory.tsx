'use client';

import React, { useMemo, useState } from 'react';
import { format, parseISO, differenceInCalendarDays } from 'date-fns';
import MonthRangePicker, { MonthRange, rangeBounds, rangeLabel } from './MonthRangePicker';
import { User, LeaveRequest, LeaveBalance, LeaveType, LeaveStatus } from '@/lib/types';
import {
  Search,
  Download,
  Trash2,
  FileText,
  CalendarCheck,
  PieChart,
  Wallet,
  ShieldAlert,
  X,
  Zap,
} from 'lucide-react';

type Employee = User & { balance?: LeaveBalance | null };

interface LeaveHistoryProps {
  leaves: LeaveRequest[];
  employees: Employee[];
  onDelete?: (leave: LeaveRequest) => void;
}


const TYPE_LABEL: Record<LeaveType, string> = { CASUAL: 'Casual', SICK: 'Sick', COMP_OFF: 'Comp-off', UNPAID: 'Unpaid' };
const TYPE_BADGE: Record<LeaveType, string> = {
  CASUAL: 'bg-sky-100 text-sky-800',
  SICK: 'bg-orange-100 text-orange-800',
  COMP_OFF: 'bg-blue-100 text-blue-800',
  UNPAID: 'bg-amber-100 text-amber-800',
};
const STATUS_ORDER: LeaveStatus[] = ['APPROVED', 'PENDING', 'REJECTED', 'CANCELLED'];
const STATUS_STYLE: Record<LeaveStatus, { badge: string; bar: string; label: string }> = {
  APPROVED: { badge: 'bg-emerald-100 text-emerald-800', bar: 'bg-emerald-500', label: 'Approved' },
  PENDING: { badge: 'bg-amber-100 text-amber-800', bar: 'bg-amber-400', label: 'Pending' },
  REJECTED: { badge: 'bg-rose-100 text-rose-800', bar: 'bg-rose-500', label: 'Rejected' },
  CANCELLED: { badge: 'bg-slate-100 text-slate-600', bar: 'bg-slate-300', label: 'Cancelled' },
};

const fmtDays = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));
const fmtDate = (s: string) => {
  try {
    return format(parseISO(s.split('T')[0]), 'd MMM yyyy');
  } catch {
    return s;
  }
};

function Card({ icon: Icon, label, children }: { icon: React.ElementType; label: string; children: React.ReactNode }) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm min-w-0">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">{label}</span>
        <Icon className="w-4 h-4 text-sky-600 flex-shrink-0" />
      </div>
      {children}
    </div>
  );
}

export default function LeaveHistory({ leaves, employees, onDelete }: LeaveHistoryProps) {
  const [employeeId, setEmployeeId] = useState<string>('ALL');
  const [status, setStatus] = useState<'ALL' | LeaveStatus>('ALL');
  const [type, setType] = useState<'ALL' | LeaveType>('ALL');
  const [range, setRange] = useState<MonthRange>(null);
  const [query, setQuery] = useState('');

  const staff = useMemo(
    () => employees.filter((e) => e.role !== 'DIRECTOR').sort((a, b) => a.name.localeCompare(b.name)),
    [employees]
  );
  const selectedEmp = staff.find((e) => e.employee_id === employeeId) || null;

  const filtered = useMemo(() => {
    const bounds = rangeBounds(range);
    const q = query.trim().toLowerCase();
    return leaves
      .filter((l) => employeeId === 'ALL' || l.employee_id === employeeId)
      .filter((l) => status === 'ALL' || l.status === status)
      .filter((l) => type === 'ALL' || l.leave_type === type)
      .filter((l) => !bounds || (l.end_date.split('T')[0] >= bounds.fromStr && l.start_date.split('T')[0] <= bounds.toStr))
      .filter(
        (l) =>
          !q ||
          l.employee_name.toLowerCase().includes(q) ||
          l.reason.toLowerCase().includes(q) ||
          (l.action_remarks || '').toLowerCase().includes(q) ||
          l.employee_id.toLowerCase().includes(q)
      )
      .sort((a, b) => b.start_date.localeCompare(a.start_date) || b.created_at.localeCompare(a.created_at));
  }, [leaves, employeeId, status, type, range, query]);

  const summary = useMemo(() => {
    const byStatus = Object.fromEntries(STATUS_ORDER.map((s) => [s, filtered.filter((l) => l.status === s).length])) as Record<
      LeaveStatus,
      number
    >;
    const approved = filtered.filter((l) => l.status === 'APPROVED');
    const approvedDays = approved.reduce((s, l) => s + Number(l.total_days || 0), 0);
    const typeDays = (Object.keys(TYPE_LABEL) as LeaveType[])
      .map((t) => ({ t, days: approved.filter((l) => l.leave_type === t).reduce((s, l) => s + Number(l.total_days || 0), 0) }))
      .sort((a, b) => b.days - a.days);
    const lastApproved = approved
      .filter((l) => l.start_date.split('T')[0] <= format(new Date(), 'yyyy-MM-dd'))
      .sort((a, b) => b.start_date.localeCompare(a.start_date))[0];
    const longest = [...approved].sort((a, b) => Number(b.total_days) - Number(a.total_days))[0];
    return {
      byStatus,
      approvedDays,
      avgLength: approved.length ? approvedDays / approved.length : 0,
      topType: typeDays[0]?.days ? typeDays[0] : null,
      lastApproved,
      longest,
      sameDay: filtered.filter((l) => l.is_same_day).length,
      overlaps: filtered.filter((l) => l.technician_overlap_flag).length,
    };
  }, [filtered]);

  const filtersActive = employeeId !== 'ALL' || status !== 'ALL' || type !== 'ALL' || range !== null || query !== '';

  const exportCsv = () => {
    const header = ['Employee ID', 'Name', 'Designation', 'Type', 'Start', 'End', 'Days', 'Half day', 'Status', 'Reason', 'Decided by', 'Decided at', 'Remarks', 'Requested at'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((l) =>
      [l.employee_id, l.employee_name, l.designation, l.leave_type, l.start_date, l.end_date, l.total_days, l.is_half_day ? 'Yes' : 'No', l.status, l.reason, l.action_by_name, l.action_at, l.action_remarks, l.created_at]
        .map(esc)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leave-history${selectedEmp ? '-' + selectedEmp.employee_id : ''}-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const b = selectedEmp?.balance;
  const selectCls =
    'px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500';

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center gap-2">
        <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={`${selectCls} lg:w-56`} aria-label="Employee">
          <option value="ALL">All employees</option>
          {staff.map((e) => (
            <option key={e.id} value={e.employee_id}>
              {e.name} ({e.employee_id})
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2 lg:flex">
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectCls} aria-label="Status">
            <option value="ALL">All statuses</option>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>{STATUS_STYLE[s].label}</option>
            ))}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className={selectCls} aria-label="Leave type">
            <option value="ALL">All types</option>
            {(Object.keys(TYPE_LABEL) as LeaveType[]).map((t) => (
              <option key={t} value={t}>{TYPE_LABEL[t]}</option>
            ))}
          </select>
        </div>
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, reason, remarks…"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <div className="flex gap-2">
          {filtersActive && (
            <button
              onClick={() => {
                setEmployeeId('ALL');
                setStatus('ALL');
                setType('ALL');
                setRange(null);
                setQuery('');
              }}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          )}
          <button
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="px-3 py-2 rounded-xl bg-desk-teal hover:bg-desk-tealDark disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Month range */}
      <div className="bg-white px-3 py-2.5 rounded-2xl border border-desk-line shadow-sm flex flex-col sm:flex-row sm:items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 sm:mr-1">Months</span>
        <MonthRangePicker value={range} onChange={setRange} />
        {range ? (
          <button
            type="button"
            onClick={() => setRange(null)}
            className="self-start sm:self-auto h-9 px-3 rounded-lg text-sm font-semibold text-desk-teal hover:bg-desk-tealSoft"
          >
            Clear · show all time
          </button>
        ) : (
          <span className="text-xs text-slate-500">Showing all time. Pick months to narrow it down.</span>
        )}
      </div>

      {/* Selected employee profile */}
      {selectedEmp && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className={`w-11 h-11 rounded-xl ${selectedEmp.avatar_color || 'bg-slate-700'} text-white font-bold flex items-center justify-center`}>
              {selectedEmp.name.charAt(0)}
            </div>
            <div className="min-w-0">
              <p className="font-bold text-slate-900">{selectedEmp.name}</p>
              <p className="text-xs text-slate-500 truncate">
                {selectedEmp.designation} · {selectedEmp.employee_id} · {selectedEmp.contact}
              </p>
            </div>
          </div>
          <span className={`self-start sm:self-center px-2.5 py-1 rounded-full text-[11px] font-bold ${selectedEmp.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
            {selectedEmp.status === 'ACTIVE' ? 'Active' : 'Inactive'}
          </span>
        </div>
      )}

      {/* Summary cards — each answers a different question */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card icon={FileText} label="Requests">
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900">{filtered.length}</p>
          {filtered.length > 0 && (
            <div className="mt-2 flex h-1.5 rounded-full overflow-hidden gap-[2px]">
              {STATUS_ORDER.filter((s) => summary.byStatus[s]).map((s) => (
                <div key={s} className={STATUS_STYLE[s].bar} style={{ width: `${(summary.byStatus[s] / filtered.length) * 100}%` }} />
              ))}
            </div>
          )}
          <p className="mt-2 text-[11px] text-slate-500 leading-relaxed">
            {STATUS_ORDER.map((s) => `${summary.byStatus[s]} ${STATUS_STYLE[s].label.toLowerCase()}`).join(' · ')}
          </p>
        </Card>

        <Card icon={CalendarCheck} label="Days approved">
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900">{fmtDays(summary.approvedDays)}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            avg {fmtDays(Number(summary.avgLength.toFixed(1)))} days per leave
            {summary.longest ? ` · longest ${fmtDays(Number(summary.longest.total_days))}d` : ''}
          </p>
        </Card>

        <Card icon={PieChart} label="Most-used type">
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900">{summary.topType ? TYPE_LABEL[summary.topType.t] : '—'}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {summary.topType && summary.approvedDays
              ? `${Math.round((summary.topType.days / summary.approvedDays) * 100)}% of approved days`
              : 'No approved leave yet'}
          </p>
        </Card>

        {selectedEmp ? (
          <Card icon={Wallet} label="Balance left">
            {b ? (
              <>
                <p className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {fmtDays(b.cl_allocated - b.cl_used - b.cl_pending + b.sl_allocated - b.sl_used - b.sl_pending + b.co_allocated - b.co_used - b.co_pending)}
                  <span className="text-xs font-semibold text-slate-400"> paid days</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  CL {fmtDays(b.cl_allocated - b.cl_used - b.cl_pending)} · SL {fmtDays(b.sl_allocated - b.sl_used - b.sl_pending)} · CO{' '}
                  {fmtDays(b.co_allocated - b.co_used - b.co_pending)} · LOP {fmtDays(b.lop_days)}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-400">No balance record this year</p>
            )}
          </Card>
        ) : (
          <Card icon={ShieldAlert} label="Flags">
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900">{summary.sameDay + summary.overlaps}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {summary.sameDay} same-day · {summary.overlaps} technician overlap
            </p>
          </Card>
        )}
      </section>

      {selectedEmp && summary.lastApproved && (
        <p className="text-xs text-slate-500 flex items-center gap-1.5 -mt-1">
          <Zap className="w-3.5 h-3.5 text-sky-600" />
          Last leave taken {fmtDate(summary.lastApproved.start_date)} (
          {differenceInCalendarDays(new Date(), parseISO(summary.lastApproved.start_date.split('T')[0]))} days ago) ·{' '}
          {TYPE_LABEL[summary.lastApproved.leave_type]}, {fmtDays(Number(summary.lastApproved.total_days))}d
        </p>
      )}

      {/* Records */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-800">
            {filtered.length} record{filtered.length === 1 ? '' : 's'}
            <span className="font-normal text-slate-500"> · {rangeLabel(range)}</span>
          </h3>
        </div>

        {filtered.length === 0 ? (
          <p className="p-10 text-center text-xs text-slate-400">No leave requests match these filters.</p>
        ) : (
          <>
            {/* Mobile list */}
            <ul className="md:hidden divide-y divide-slate-100">
              {filtered.map((l) => (
                <li key={l.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{l.employee_name}</p>
                      <p className="text-slate-500">
                        {fmtDate(l.start_date)}
                        {l.end_date !== l.start_date ? ` → ${fmtDate(l.end_date)}` : ''} · {fmtDays(Number(l.total_days))}d
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${STATUS_STYLE[l.status].badge}`}>
                      {STATUS_STYLE[l.status].label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${TYPE_BADGE[l.leave_type]}`}>{TYPE_LABEL[l.leave_type]}</span>
                    {l.is_half_day ? <span className="text-[10px] text-slate-500">Half day</span> : null}
                    {l.is_same_day ? <span className="text-[10px] text-amber-700 font-semibold">Same-day</span> : null}
                  </div>
                  <p className="text-slate-600 italic">&ldquo;{l.reason}&rdquo;</p>
                  {l.action_by_name && (
                    <p className="text-slate-500">
                      {STATUS_STYLE[l.status].label} by {l.action_by_name}
                      {l.action_remarks ? ` — ${l.action_remarks}` : ''}
                    </p>
                  )}
                  {onDelete && (
                    <button onClick={() => onDelete(l)} className="text-rose-600 font-semibold flex items-center gap-1 pt-1">
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                </li>
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Employee</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Dates</th>
                    <th className="px-3 py-2.5 text-right">Days</th>
                    <th className="px-3 py-2.5">Reason</th>
                    <th className="px-3 py-2.5">Decision</th>
                    <th className="px-3 py-2.5">Status</th>
                    {onDelete && <th className="px-4 py-2.5" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {filtered.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50 align-top">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{l.employee_name}</p>
                        <p className="text-[10px] text-slate-500">{l.designation} · {l.employee_id}</p>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${TYPE_BADGE[l.leave_type]}`}>{TYPE_LABEL[l.leave_type]}</span>
                        {l.is_same_day ? <p className="mt-1 text-[10px] text-amber-700 font-semibold">Same-day</p> : null}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {fmtDate(l.start_date)}
                        {l.end_date !== l.start_date && <p className="text-slate-500">→ {fmtDate(l.end_date)}</p>}
                        {l.is_half_day ? <p className="text-[10px] text-slate-500">{l.half_day_period === 'SECOND_HALF' ? '2nd half' : '1st half'}</p> : null}
                      </td>
                      <td className="px-3 py-3 text-right font-bold tabular-nums">{fmtDays(Number(l.total_days))}</td>
                      <td className="px-3 py-3 max-w-[220px] text-slate-600">{l.reason}</td>
                      <td className="px-3 py-3 max-w-[200px] text-slate-600">
                        {l.action_by_name ? (
                          <>
                            <p className="font-semibold text-slate-700">{l.action_by_name}</p>
                            {l.action_at && <p className="text-[10px] text-slate-400">{fmtDate(l.action_at)}</p>}
                            {l.action_remarks && <p className="italic">{l.action_remarks}</p>}
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${STATUS_STYLE[l.status].badge}`}>
                          {STATUS_STYLE[l.status].label}
                        </span>
                      </td>
                      {onDelete && (
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => onDelete(l)}
                            title="Delete leave request"
                            aria-label="Delete leave request"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

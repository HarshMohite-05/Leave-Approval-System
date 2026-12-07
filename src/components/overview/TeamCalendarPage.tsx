'use client';

import React, { useMemo, useRef, useState } from 'react';
import { addDays, format, parseISO, startOfMonth } from 'date-fns';
import { User, LeaveRequest, Holiday, LeaveBalance } from '@/lib/types';
import { holidaySetOf, isWorkingDay, ymd, fmtRange, fmtDays, LEAVE_TYPE_LABEL } from '@/lib/leave-calendar';
import TeamCalendar from './TeamCalendar';
import RemindDirectorsButton from '../RemindDirectorsButton';
import {
  Phone,
  Mail,
  Check,
  X,
  Trash2,
  AlertTriangle,
  Wrench,
  Users,
  CalendarSearch,
  ChevronRight,
  UserCheck,
  UserMinus,
} from 'lucide-react';

type Employee = User & { balance?: LeaveBalance | null };

interface TeamCalendarPageProps {
  currentUser: User;
  month: Date;
  onMonthChange: (m: Date) => void;
  leaves: LeaveRequest[];
  employees: Employee[];
  holidays: Holiday[];
  onRefreshData: () => void;
}

const initials = (n: string) =>
  n
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
const isTech = (e: { designation: string }) => e.designation.toLowerCase().includes('technician');
const dateOnly = (s: string) => s.split('T')[0];
const covers = (l: LeaveRequest, day: string) => dateOnly(l.start_date) <= day && dateOnly(l.end_date) >= day;

export default function TeamCalendarPage({
  currentUser,
  month,
  onMonthChange,
  leaves,
  employees,
  holidays,
  onRefreshData,
}: TeamCalendarPageProps) {
  const [employeeId, setEmployeeId] = useState('ALL');
  const [role, setRole] = useState('ALL');
  const [showPending, setShowPending] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const calendarRef = useRef<HTMLDivElement>(null);

  const isDirector = currentUser.role === 'DIRECTOR';
  const hs = useMemo(() => holidaySetOf(holidays), [holidays]);
  const staff = useMemo(
    () => employees.filter((e) => e.status === 'ACTIVE' && e.role !== 'DIRECTOR').sort((a, b) => a.name.localeCompare(b.name)),
    [employees]
  );
  const byId = useMemo(() => new Map(employees.map((e) => [e.employee_id, e])), [employees]);
  const roles = useMemo(() => Array.from(new Set(staff.map((e) => e.designation))).sort(), [staff]);

  // Filters apply to everything except the team-wide coverage risks
  const inScope = (empId: string) => {
    if (employeeId !== 'ALL' && empId !== employeeId) return false;
    if (role !== 'ALL' && byId.get(empId)?.designation !== role) return false;
    return true;
  };
  const scopedStaff = staff.filter((e) => inScope(e.employee_id));
  const scopedLeaves = leaves.filter(
    (l) => inScope(l.employee_id) && (l.status === 'APPROVED' || (showPending && l.status === 'PENDING'))
  );

  const todayStr = ymd(new Date());

  const nextWorkingDayAfter = (d: string) => {
    let x = addDays(parseISO(d), 1);
    for (let i = 0; i < 14 && !isWorkingDay(x, hs); i++) x = addDays(x, 1);
    return x;
  };

  // ---------- Today ----------
  const outToday = scopedLeaves.filter((l) => l.status === 'APPROVED' && covers(l, todayStr));
  const outIds = new Set(outToday.filter((l) => !l.is_half_day).map((l) => l.employee_id));
  const inToday = scopedStaff.filter((e) => !outIds.has(e.employee_id));
  const todayIsWorking = isWorkingDay(new Date(), hs);

  // ---------- Pending that needs a decision ----------
  const monthStart = format(startOfMonth(month), 'yyyy-MM');
  const pendingToAct = leaves
    .filter((l) => l.status === 'PENDING' && inScope(l.employee_id))
    .filter((l) => dateOnly(l.end_date) >= todayStr || dateOnly(l.start_date).startsWith(monthStart))
    .sort((a, b) => a.start_date.localeCompare(b.start_date));

  const othersOutDuring = (l: LeaveRequest) =>
    Array.from(
      new Set(
        leaves
          .filter(
            (o) =>
              o.id !== l.id &&
              o.status === 'APPROVED' &&
              o.employee_id !== l.employee_id &&
              dateOnly(o.start_date) <= dateOnly(l.end_date) &&
              dateOnly(o.end_date) >= dateOnly(l.start_date)
          )
          .map((o) => o.employee_name.split(' ')[0])
      )
    );

  // ---------- Coverage risks, next 30 working days (team-wide) ----------
  const risks = useMemo(() => {
    const techs = staff.filter(isTech);
    const threshold = Math.max(2, Math.ceil(staff.length / 3));
    const list: { day: string; kind: 'NO_TECH' | 'NO_TECH_IF' | 'LOW'; text: string }[] = [];
    for (let i = 0; i <= 30; i++) {
      const d = addDays(new Date(), i);
      if (!isWorkingDay(d, hs)) continue;
      const day = ymd(d);
      const approved = leaves.filter((l) => l.status === 'APPROVED' && covers(l, day));
      const pend = leaves.filter((l) => l.status === 'PENDING' && covers(l, day));
      const techOut = new Set(approved.filter((l) => !l.is_half_day && techs.some((t) => t.employee_id === l.employee_id)).map((l) => l.employee_id));
      const techOutIf = new Set([
        ...Array.from(techOut),
        ...pend.filter((l) => !l.is_half_day && techs.some((t) => t.employee_id === l.employee_id)).map((l) => l.employee_id),
      ]);
      const outCount = new Set(approved.map((l) => l.employee_id)).size;
      if (techs.length && techOut.size >= techs.length) list.push({ day, kind: 'NO_TECH', text: 'No technician available' });
      else if (techs.length && techOutIf.size >= techs.length) list.push({ day, kind: 'NO_TECH_IF', text: 'No technician if pending leave is approved' });
      else if (outCount >= threshold) list.push({ day, kind: 'LOW', text: `${outCount} of ${staff.length} staff out` });
    }
    return list;
  }, [leaves, staff, hs]);

  // ---------- Next 7 days ----------
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(new Date(), i);
    const day = ymd(d);
    const out = scopedLeaves.filter((l) => l.status === 'APPROVED' && covers(l, day));
    const pend = scopedLeaves.filter((l) => l.status === 'PENDING' && covers(l, day));
    return { d, day, out, pend, working: isWorkingDay(d, hs), risk: risks.find((r) => r.day === day) };
  });

  // ---------- Actions ----------
  const jumpTo = (day: string) => {
    onMonthChange(startOfMonth(parseISO(day)));
    setSelected(day);
    requestAnimationFrame(() => calendarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const decide = async (leave: LeaveRequest, action: 'APPROVE' | 'REJECT') => {
    let remarks = 'Approved from team calendar.';
    if (action === 'REJECT') {
      const r = window.prompt(`Reason for rejecting ${leave.employee_name}'s leave (${fmtRange(leave.start_date, leave.end_date)}):`);
      if (r === null) return;
      remarks = r.trim() || 'Rejected from team calendar.';
    }
    setBusy(leave.id);
    try {
      const res = await fetch(`/api/leaves/${leave.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, actor_id: currentUser.id, remarks }),
      });
      const data = await res.json();
      if (!res.ok) alert(data.error || 'Failed to update request');
      else onRefreshData();
    } catch (err: any) {
      alert(err.message || 'Error updating request');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (leave: LeaveRequest) => {
    if (!confirm(`Delete ${leave.employee_name}'s ${LEAVE_TYPE_LABEL[leave.leave_type].toLowerCase()} (${fmtRange(leave.start_date, leave.end_date)})? The days go back to their balance.`)) return;
    setBusy(leave.id);
    try {
      const res = await fetch(`/api/leaves/${leave.id}?caller_id=${currentUser.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) alert(data.error || 'Failed to delete leave');
      else onRefreshData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setBusy(null);
    }
  };

  const contactButtons = (empId: string, compact = false) => {
    const e = byId.get(empId);
    if (!e) return null;
    const cls = `inline-flex items-center justify-center rounded-lg border border-desk-line text-desk-teal hover:bg-desk-tealSoft ${compact ? 'w-8 h-8' : 'h-8 px-2.5 gap-1 text-xs font-semibold'}`;
    return (
      <>
        {e.contact && (
          <a href={`tel:${e.contact}`} className={cls} title={`Call ${e.name} (${e.contact})`} aria-label={`Call ${e.name}`}>
            <Phone className="w-3.5 h-3.5" />
            {!compact && 'Call'}
          </a>
        )}
        {e.email && (
          <a href={`mailto:${e.email}`} className={cls} title={`Email ${e.name}`} aria-label={`Email ${e.name}`}>
            <Mail className="w-3.5 h-3.5" />
            {!compact && 'Email'}
          </a>
        )}
      </>
    );
  };

  const canDecide = currentUser.role === 'DIRECTOR';
  const decisionButtons = (l: LeaveRequest) =>
    !canDecide ? (
      <RemindDirectorsButton leaveId={l.id} callerId={currentUser.id} compact />
    ) : (
    <>
      <button
        disabled={busy === l.id}
        onClick={() => decide(l, 'APPROVE')}
        className="h-8 px-3 rounded-lg bg-desk-teal hover:bg-desk-tealDark text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
      >
        <Check className="w-3.5 h-3.5" /> Approve
      </button>
      <button
        disabled={busy === l.id}
        onClick={() => decide(l, 'REJECT')}
        className="h-8 px-3 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
      >
        <X className="w-3.5 h-3.5" /> Reject
      </button>
    </>
    );

  const selectCls =
    'h-10 px-3 rounded-lg border border-desk-line bg-white text-sm font-semibold text-desk-ink focus:outline-none focus:ring-2 focus:ring-desk-teal/40';
  const card = 'rounded-2xl border border-desk-line bg-white p-4 sm:p-5';

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-2xl border border-desk-line bg-white p-3">
        <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={selectCls} aria-label="Employee">
          <option value="ALL">All employees</option>
          {staff.map((e) => (
            <option key={e.id} value={e.employee_id}>{e.name}</option>
          ))}
        </select>
        <select value={role} onChange={(e) => setRole(e.target.value)} className={selectCls} aria-label="Role">
          <option value="ALL">All roles</option>
          {roles.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-sm font-medium text-desk-ink px-2 cursor-pointer select-none">
          <input type="checkbox" checked={showPending} onChange={(e) => setShowPending(e.target.checked)} className="w-4 h-4 accent-desk-teal" />
          Show pending requests
        </label>
        {(employeeId !== 'ALL' || role !== 'ALL' || !showPending) && (
          <button
            onClick={() => {
              setEmployeeId('ALL');
              setRole('ALL');
              setShowPending(true);
            }}
            className="sm:ml-auto h-10 px-3 rounded-lg text-sm font-semibold text-slate-600 hover:bg-desk-sand"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Needs your action (Directors) / Waiting for the Directors (Admin) */}
      {(pendingToAct.length > 0 || risks.length > 0) && (
        <section className={`${card} border-amber-200 bg-amber-50/40`}>
          <h2 className="text-lg font-bold text-desk-ink flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" /> {canDecide ? 'Needs your action' : 'Waiting for the Directors'}
          </h2>

          {pendingToAct.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                {pendingToAct.length} request{pendingToAct.length === 1 ? '' : 's'} to decide
              </p>
              <ul className="divide-y divide-desk-line/70 rounded-xl bg-white border border-desk-line">
                {pendingToAct.map((l) => {
                  const others = othersOutDuring(l);
                  return (
                    <li key={l.id} className="flex flex-col lg:flex-row lg:items-center gap-2 px-3 py-2.5">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 text-xs font-bold flex items-center justify-center flex-shrink-0">
                          {initials(l.employee_name)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-desk-ink truncate">
                            {l.employee_name}
                            <span className="font-normal text-slate-500"> · {fmtRange(l.start_date, l.end_date)}</span>
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {LEAVE_TYPE_LABEL[l.leave_type]} ·{' '}
                            {l.is_half_day ? `half day (${l.half_day_period === 'SECOND_HALF' ? '2nd' : '1st'})` : `${fmtDays(Number(l.total_days))} day(s)`}
                            {others.length > 0 && <span className="text-amber-800"> · also out: {others.join(', ')}</span>}
                            {l.technician_overlap_flag ? <span className="text-rose-700 font-semibold"> · both technicians off</span> : null}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {decisionButtons(l)}
                        <button
                          onClick={() => jumpTo(dateOnly(l.start_date))}
                          className="h-8 px-2.5 rounded-lg text-xs font-semibold text-desk-teal hover:bg-desk-tealSoft inline-flex items-center gap-1"
                        >
                          <CalendarSearch className="w-3.5 h-3.5" /> See day
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {risks.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Coverage risks · next 30 days</p>
              <div className="flex flex-wrap gap-2">
                {risks.map((r) => (
                  <button
                    key={r.day}
                    onClick={() => jumpTo(r.day)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                      r.kind === 'NO_TECH'
                        ? 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100'
                        : 'bg-white border-amber-300 text-amber-900 hover:bg-amber-50'
                    }`}
                  >
                    {r.kind === 'LOW' ? <Users className="w-3.5 h-3.5" /> : <Wrench className="w-3.5 h-3.5" />}
                    {format(parseISO(r.day), 'EEE d MMM')} · {r.text}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Today */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className={card}>
          <h2 className="text-lg font-bold text-desk-ink flex items-center gap-2">
            <UserMinus className="w-5 h-5 text-desk-teal" /> Out today
            <span className="text-sm font-normal text-slate-500">· {format(new Date(), 'EEE d MMM')}</span>
          </h2>
          {!todayIsWorking ? (
            <p className="mt-3 text-sm text-slate-500">Today is a Sunday or company holiday.</p>
          ) : outToday.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">Everyone{employeeId !== 'ALL' || role !== 'ALL' ? ' in this filter' : ''} is in today.</p>
          ) : (
            <ul className="mt-2 divide-y divide-desk-line/70">
              {outToday.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="w-9 h-9 rounded-full bg-desk-teal text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                    {initials(l.employee_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-desk-ink truncate">{l.employee_name}</p>
                    <p className="text-xs text-slate-600">
                      {LEAVE_TYPE_LABEL[l.leave_type]}
                      {l.is_half_day
                        ? ` · ${l.half_day_period === 'SECOND_HALF' ? 'second' : 'first'} half only`
                        : ` · back ${format(nextWorkingDayAfter(dateOnly(l.end_date)), 'EEE d MMM')}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {contactButtons(l.employee_id)}
                    {isDirector && (
                      <button
                        disabled={busy === l.id}
                        onClick={() => remove(l)}
                        title="Delete this leave"
                        aria-label={`Delete ${l.employee_name}'s leave`}
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={card}>
          <h2 className="text-lg font-bold text-desk-ink flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-desk-teal" /> In today
            <span className="text-sm font-normal text-slate-500">
              · {todayIsWorking ? `${inToday.length} of ${scopedStaff.length}` : 'day off'}
            </span>
          </h2>
          {todayIsWorking && (
            <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {inToday.map((e) => (
                <li key={e.id} className="flex items-center gap-2.5 rounded-xl border border-desk-line px-3 py-2">
                  <span className="w-8 h-8 rounded-full bg-desk-tealSoft text-desk-tealDark text-xs font-bold flex items-center justify-center flex-shrink-0">
                    {initials(e.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-desk-ink truncate">{e.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {e.designation}
                      {outToday.some((l) => l.employee_id === e.employee_id) ? ' · half day off' : ''}
                    </p>
                  </div>
                  {contactButtons(e.employee_id, true)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Next 7 days */}
      <section className={card}>
        <h2 className="text-lg font-bold text-desk-ink mb-3">Next 7 days</h2>
        <div className="flex gap-2 overflow-x-auto snap-x snap-mandatory scroll-px-4 -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-7 sm:overflow-visible">
          {week.map((w) => (
            <button
              key={w.day}
              onClick={() => jumpTo(w.day)}
              className={`flex-shrink-0 w-[30%] min-w-[104px] sm:w-auto sm:min-w-0 snap-start flex flex-col items-start justify-start rounded-xl border p-2.5 text-left transition-colors ${
                selected === w.day ? 'border-desk-teal ring-2 ring-desk-teal/30' : 'border-desk-line hover:border-desk-teal'
              } ${!w.working ? 'bg-slate-50' : w.risk?.kind === 'NO_TECH' ? 'bg-rose-50' : 'bg-white'}`}
            >
              <p className="text-xs font-semibold text-slate-500">{w.day === todayStr ? 'Today' : format(w.d, 'EEE')}</p>
              <p className="text-lg font-bold text-desk-ink leading-tight">{format(w.d, 'd MMM')}</p>
              {!w.working ? (
                <p className="text-[11px] text-slate-400 mt-1">Day off</p>
              ) : (
                <>
                  <p className={`text-[11px] mt-1 font-semibold ${w.out.length ? 'text-desk-teal' : 'text-slate-500'}`}>
                    {w.out.length ? `${w.out.length} out` : 'All in'}
                    {w.pend.length ? <span className="text-amber-700"> · {w.pend.length} pending</span> : null}
                  </p>
                  {w.out.length > 0 && (
                    <p className="text-[11px] text-slate-600 truncate">{w.out.map((l) => l.employee_name.split(' ')[0]).join(', ')}</p>
                  )}
                  {w.risk && w.risk.kind !== 'LOW' && (
                    <p className={`text-[11px] font-semibold flex items-center gap-1 ${w.risk.kind === 'NO_TECH' ? 'text-rose-700' : 'text-amber-800'}`}>
                      <Wrench className="w-3 h-3" /> {w.risk.kind === 'NO_TECH' ? 'No tech' : 'Tech risk'}
                    </p>
                  )}
                </>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* Month calendar with actions in the day panel */}
      <div ref={calendarRef} className="scroll-mt-4">
        <TeamCalendar
          month={month}
          onMonthChange={onMonthChange}
          leaves={scopedLeaves}
          holidays={holidays}
          employees={scopedStaff}
          selected={selected}
          onSelect={setSelected}
          renderLeaveActions={(l, isPending) => (
            <>
              {isPending ? decisionButtons(l) : contactButtons(l.employee_id, true)}
              {!isPending && isDirector && (
                <button
                  disabled={busy === l.id}
                  onClick={() => remove(l)}
                  title="Delete this leave"
                  aria-label={`Delete ${l.employee_name}'s leave`}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        />
      </div>
    </div>
  );
}

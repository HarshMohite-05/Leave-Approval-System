'use client';

import React, { useMemo, useState } from 'react';
import { endOfMonth, format, startOfMonth } from 'date-fns';
import { User, LeaveRequest, Holiday, LeaveBalance } from '@/lib/types';
import { fmtRange, fmtDays, LEAVE_TYPE_LABEL } from '@/lib/leave-calendar';
import { ArrowRight, AlertTriangle } from 'lucide-react';
import ApplyLeaveCard from './ApplyLeaveCard';
import StaffingChart from './StaffingChart';
import TeamCalendar from './TeamCalendar';
import MonthlyLeaveTable from './MonthlyLeaveTable';

type Employee = User & { balance?: LeaveBalance | null };

export interface OverviewLinks {
  requests: string;
  roster: string;
  onLeave: string;
  payroll: string;
}

interface WorkforceOverviewProps {
  currentUser: User;
  balance: LeaveBalance | null;
  month: Date;
  leaves: LeaveRequest[];
  employees: Employee[];
  holidays: Holiday[];
  links: OverviewLinks;
  onNavigate: (view: string) => void;
  onRefreshData: () => void;
}

export function KpiCard({
  label,
  value,
  accent,
  pill,
  linkLabel,
  onClick,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  accent: 'amber' | 'teal';
  pill?: string;
  linkLabel?: string;
  onClick?: () => void;
  hint?: string;
}) {
  return (
    <div
      className={`relative rounded-2xl border border-desk-line bg-white pl-6 pr-4 py-4 overflow-hidden min-w-0 before:absolute before:inset-y-0 before:left-0 before:w-1.5 ${
        accent === 'amber' ? 'before:bg-desk-amber' : 'before:bg-desk-teal'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-base sm:text-lg font-semibold text-desk-ink leading-tight">{label}</p>
      </div>
      <div className="flex items-center justify-between gap-2 mt-1">
        <p className="text-4xl font-extrabold text-desk-ink leading-none">{value}</p>
        {pill && <span className="px-2.5 py-1 rounded-lg bg-desk-amberSoft text-amber-900 text-xs font-semibold">{pill}</span>}
      </div>
      {hint && <p className="text-xs text-slate-500 mt-1.5 truncate">{hint}</p>}
      {linkLabel && onClick && (
        <button onClick={onClick} className="mt-2 text-desk-teal font-semibold text-[15px] inline-flex items-center gap-1.5 hover:underline">
          {linkLabel} <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export default function WorkforceOverview({
  currentUser,
  balance,
  month,
  leaves,
  employees,
  holidays,
  links,
  onNavigate,
  onRefreshData,
}: WorkforceOverviewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const k = useMemo(() => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const staff = employees.filter((e) => e.status === 'ACTIVE' && e.role !== 'DIRECTOR');
    const staffIds = new Set(staff.map((e) => e.employee_id));
    const outToday = leaves.filter(
      (l) => l.status === 'APPROVED' && staffIds.has(l.employee_id) && l.start_date.split('T')[0] <= todayStr && l.end_date.split('T')[0] >= todayStr
    );
    const absentWeight = outToday.reduce((s, l) => s + (l.is_half_day ? 0.5 : 1), 0);
    const pending = leaves
      .filter((l) => l.status === 'PENDING')
      .sort((a, b) => a.start_date.localeCompare(b.start_date));

    const mStart = format(startOfMonth(month), 'yyyy-MM-dd');
    const mEnd = format(endOfMonth(month), 'yyyy-MM-dd');
    const inMonth = (l: LeaveRequest) => l.start_date.split('T')[0] <= mEnd && l.end_date.split('T')[0] >= mStart;
    const pendingInMonth = leaves.filter((l) => l.status === 'PENDING' && inMonth(l)).length;
    const lopInMonth = leaves.filter((l) => l.status === 'APPROVED' && l.leave_type === 'UNPAID' && inMonth(l)).length;

    const techs = staff.filter((e) => e.designation.toLowerCase().includes('technician'));
    const techsOut = new Set(outToday.filter((l) => !l.is_half_day).map((l) => l.employee_id));
    const techsIn = techs.filter((t) => !techsOut.has(t.employee_id)).length;

    return {
      techs,
      techsIn,
      staff,
      staffIds,
      outToday,
      working: Math.max(0, staff.length - absentWeight),
      pending,
      pendingInMonth,
      lopInMonth,
      exceptions: pendingInMonth + lopInMonth,
    };
  }, [leaves, employees, month]);

  const decide = async (leave: LeaveRequest, action: 'APPROVE' | 'REJECT') => {
    let remarks = 'Approved from overview.';
    if (action === 'REJECT') {
      const r = window.prompt(`Reason for rejecting ${leave.employee_name}'s leave (${fmtRange(leave.start_date, leave.end_date)}):`);
      if (r === null) return;
      remarks = r.trim() || 'Rejected from overview.';
    }
    setBusyId(leave.id);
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
      setBusyId(null);
    }
  };

  const showApply = currentUser.role !== 'DIRECTOR';
  const fmtCount = (n: number) => (Number.isInteger(n) ? n : n.toFixed(1));
  const preview = k.pending.slice(0, 3);

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
        <KpiCard
          label="Pending requests"
          value={k.pending.length}
          accent="amber"
          pill={k.pending.length ? 'Pending' : undefined}
          hint={k.pending.some((l) => l.technician_overlap_flag) ? '⚠ Includes a technician overlap' : undefined}
          linkLabel="Review requests"
          onClick={() => onNavigate(links.requests)}
        />
        <KpiCard
          label="Working today"
          value={fmtCount(k.working)}
          accent="teal"
          hint={`of ${k.staff.length} staff${k.techs.length ? ` · technicians ${k.techsIn}/${k.techs.length}${k.techsIn === 0 ? ' ⚠' : ''}` : ''}`}
          linkLabel="View roster"
          onClick={() => onNavigate(links.roster)}
        />
        <KpiCard
          label="On leave today"
          value={k.outToday.length}
          accent="teal"
          hint={k.outToday.length ? k.outToday.map((l) => l.employee_name.split(' ')[0] + (l.is_half_day ? ' (½)' : '')).join(', ') : 'Full attendance'}
          linkLabel="View employees"
          onClick={() => onNavigate(links.onLeave)}
        />
        <KpiCard
          label="Payroll exceptions"
          value={k.exceptions}
          accent="amber"
          pill={k.exceptions ? 'Pending' : undefined}
          hint={`${k.pendingInMonth} unresolved · ${k.lopInMonth} unpaid (${format(month, 'MMM')})`}
          linkLabel="Resolve"
          onClick={() => onNavigate(k.pendingInMonth ? links.requests : links.payroll)}
        />
      </section>

      {/* Approvals (+ apply for leave, for admins only — the Director does not apply for leave) */}
      <div className={`grid grid-cols-1 gap-5 ${showApply ? 'xl:grid-cols-[1.25fr_1fr]' : ''}`}>
        <section className="rounded-2xl border border-desk-line bg-white p-5 sm:p-6">
          <h2 className="text-2xl font-bold text-desk-ink mb-4">Leave approvals</h2>
          {preview.length === 0 ? (
            <p className="py-10 text-center text-slate-500">No requests waiting. You&rsquo;re all caught up.</p>
          ) : (
            <>
              <div className="hidden sm:grid grid-cols-[1fr_1fr_auto] gap-3 px-6 py-2 rounded-lg bg-desk-sand text-desk-ink font-semibold text-[15px]">
                <span>Employee</span>
                <span>Leave dates</span>
                <span className="w-[190px]" />
              </div>
              <ul>
                {preview.map((l) => (
                  <li
                    key={l.id}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 sm:gap-3 items-center px-2 sm:px-4 py-3 border-b border-desk-line/80 last:border-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-desk-tealSoft text-desk-tealDark font-bold flex items-center justify-center flex-shrink-0">
                        {l.employee_name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-desk-ink text-[17px] truncate">{l.employee_name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {LEAVE_TYPE_LABEL[l.leave_type]}
                          {l.technician_overlap_flag ? (
                            <span className="text-rose-700 font-semibold inline-flex items-center gap-0.5 ml-1">
                              <AlertTriangle className="w-3 h-3" /> overlap
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>
                    <div className="text-[17px] text-desk-ink sm:pl-0 pl-[52px]">
                      {fmtRange(l.start_date, l.end_date)}
                      <span className="text-xs text-slate-500 ml-1.5">
                        {l.is_half_day ? `½ day · ${l.half_day_period === 'SECOND_HALF' ? '2nd' : '1st'} half` : `${fmtDays(Number(l.total_days))}d`}
                      </span>
                    </div>
                    <div className="flex gap-2 sm:pl-0 pl-[52px]">
                      <button
                        disabled={busyId === l.id}
                        onClick={() => decide(l, 'APPROVE')}
                        className="px-4 py-1.5 rounded-lg border border-desk-teal text-desk-teal font-semibold hover:bg-desk-tealSoft disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        disabled={busyId === l.id}
                        onClick={() => decide(l, 'REJECT')}
                        className="px-4 py-1.5 rounded-lg border border-rose-700 text-rose-700 font-semibold hover:bg-rose-50 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          {k.pending.length > 0 && (
            <button
              onClick={() => onNavigate(links.requests)}
              className="mt-3 text-desk-teal font-semibold text-[15px] inline-flex items-center gap-1.5 hover:underline"
            >
              View all {k.pending.length} request{k.pending.length === 1 ? '' : 's'} <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </section>

        {showApply && (
          <ApplyLeaveCard
            currentUser={currentUser}
            balance={balance}
            allActiveLeaves={leaves.filter((l) => l.status === 'APPROVED' || l.status === 'PENDING')}
            holidays={holidays}
            onSubmitted={onRefreshData}
            title="Apply for leave"
          />
        )}
      </div>

      {/* Staffing + Calendar */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <StaffingChart month={month} leaves={leaves} holidays={holidays} headcount={k.staff.length} staffIds={k.staffIds} />
        <TeamCalendar month={month} leaves={leaves} holidays={holidays} employees={employees} />
      </div>

      <MonthlyLeaveTable month={month} leaves={leaves} employees={employees} holidays={holidays} />
    </div>
  );
}

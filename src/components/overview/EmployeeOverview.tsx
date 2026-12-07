'use client';

import React from 'react';
import { User, LeaveRequest, Holiday, LeaveBalance } from '@/lib/types';
import { fmtDays } from '@/lib/leave-calendar';
import { KpiCard } from './WorkforceOverview';
import ApplyLeaveCard from './ApplyLeaveCard';
import TeamCalendar from './TeamCalendar';

interface EmployeeOverviewProps {
  currentUser: User;
  balance: LeaveBalance | null;
  month: Date;
  myLeaves: LeaveRequest[];
  allActiveLeaves: LeaveRequest[];
  holidays: Holiday[];
  showApply?: boolean;
  onOpenRequests: () => void;
  onRefreshData: () => void;
}

export default function EmployeeOverview({
  currentUser,
  balance,
  month,
  myLeaves,
  allActiveLeaves,
  holidays,
  showApply = true,
  onOpenRequests,
  onRefreshData,
}: EmployeeOverviewProps) {
  const b = balance;
  const left = (alloc: number, used: number, pending: number) => alloc - used - pending;
  const pending = myLeaves.filter((l) => l.status === 'PENDING');

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
        <KpiCard
          label="Casual leave"
          accent="teal"
          value={
            <>
              {b ? fmtDays(left(b.cl_allocated, b.cl_used, b.cl_pending)) : '—'}
              <span className="text-lg font-semibold text-slate-400"> / {b ? fmtDays(b.cl_allocated) : 12}</span>
            </>
          }
          hint={b ? `${fmtDays(b.cl_used)} used · ${fmtDays(b.cl_pending)} awaiting approval` : undefined}
        />
        <KpiCard
          label="Sick leave"
          accent="teal"
          value={
            <>
              {b ? fmtDays(left(b.sl_allocated, b.sl_used, b.sl_pending)) : '—'}
              <span className="text-lg font-semibold text-slate-400"> / {b ? fmtDays(b.sl_allocated) : 12}</span>
            </>
          }
          hint={b ? `${fmtDays(b.sl_used)} used · ${fmtDays(b.sl_pending)} awaiting approval` : undefined}
        />
        <KpiCard
          label="Comp-off & LOP"
          accent="amber"
          value={b ? fmtDays(left(b.co_allocated, b.co_used, b.co_pending)) : '—'}
          hint={b ? `comp-off left of ${fmtDays(b.co_allocated)} granted · ${fmtDays(b.lop_days)} LOP days` : undefined}
        />
        <KpiCard
          label="Pending requests"
          accent="amber"
          value={pending.length}
          pill={pending.length ? 'Pending' : undefined}
          linkLabel="My requests"
          onClick={onOpenRequests}
        />
      </section>

      <div className={`grid grid-cols-1 gap-5 ${showApply ? 'xl:grid-cols-2' : ''}`}>
        {showApply && (
          <ApplyLeaveCard
            currentUser={currentUser}
            balance={balance}
            allActiveLeaves={allActiveLeaves}
            holidays={holidays}
            onSubmitted={onRefreshData}
            title={`Hi, ${currentUser.name.split(' ')[0]}`}
          />
        )}
        <TeamCalendar month={month} leaves={myLeaves} holidays={holidays} title="My calendar" />
      </div>
    </div>
  );
}

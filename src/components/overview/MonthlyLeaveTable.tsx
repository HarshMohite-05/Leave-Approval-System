'use client';

import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { User, LeaveRequest, Holiday, LeaveBalance } from '@/lib/types';
import { holidaySetOf, leaveDaysByDate, workingDaysOfMonth, fmtDays } from '@/lib/leave-calendar';
import { Download, ChevronDown } from 'lucide-react';

type Employee = User & { balance?: LeaveBalance | null };

interface MonthlyLeaveTableProps {
  month: Date;
  leaves: LeaveRequest[];
  employees: Employee[];
  holidays: Holiday[];
}

export default function MonthlyLeaveTable({ month, leaves, employees, holidays }: MonthlyLeaveTableProps) {
  const [filter, setFilter] = useState('ALL');
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const rows = useMemo(() => {
    const hs = holidaySetOf(holidays);
    const scheduled = workingDaysOfMonth(month, hs).length;
    const byDate = leaveDaysByDate(leaves.filter((l) => l.status === 'APPROVED'), month, hs);
    const paid = new Map<string, number>();
    const unpaid = new Map<string, number>();
    for (const list of Array.from(byDate.values())) {
      for (const d of list) {
        const m = d.leave.leave_type === 'UNPAID' ? unpaid : paid;
        m.set(d.leave.employee_id, (m.get(d.leave.employee_id) || 0) + d.weight);
      }
    }
    return employees
      .filter((e) => e.status === 'ACTIVE')
      .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'DIRECTOR' ? 1 : b.role === 'DIRECTOR' ? -1 : 0))
      .map((e) => {
        const p = paid.get(e.employee_id) || 0;
        const u = unpaid.get(e.employee_id) || 0;
        return { emp: e, scheduled, paid: p, unpaid: u, worked: Math.max(0, scheduled - p - u) };
      });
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

  const exportCsv = () => {
    const chosen = visible.filter((r) => picked.size === 0 || picked.has(r.emp.employee_id));
    const header = [
      'Month', 'Employee ID', 'Name', 'Designation', 'Scheduled days', 'Days worked', 'Paid leave', 'Unpaid leave (LOP)',
      'Casual used / allocated', 'Sick used / allocated', 'Comp-off used / allocated',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = chosen.map((r) => {
      const b = r.emp.balance;
      return [
        format(month, 'yyyy-MM'), r.emp.employee_id, r.emp.name, r.emp.designation, r.scheduled, r.worked, r.paid, r.unpaid,
        b ? `${b.cl_used} / ${b.cl_allocated}` : '', b ? `${b.sl_used} / ${b.sl_allocated}` : '', b ? `${b.co_used} / ${b.co_allocated}` : '',
      ].map(esc).join(',');
    });
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll-${format(month, 'yyyy-MM')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-2xl border border-desk-line bg-white p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <h2 className="text-2xl font-bold text-desk-ink">Monthly leave history</h2>
          <span className="hidden sm:block h-6 w-px bg-desk-line" />
          <span className="hidden sm:block text-lg text-slate-700">{format(month, 'MMMM yyyy')}</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="Employee"
              className="appearance-none h-11 w-full sm:w-56 pl-4 pr-10 rounded-lg border border-desk-line bg-white text-[15px] text-desk-ink focus:outline-none focus:ring-2 focus:ring-desk-teal/40"
            >
              <option value="ALL">All employees</option>
              {rows.map((r) => (
                <option key={r.emp.id} value={r.emp.employee_id}>{r.emp.name}</option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          </div>
          <button
            onClick={exportCsv}
            className="h-11 px-5 rounded-lg bg-desk-teal hover:bg-desk-tealDark text-white font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export payroll CSV{picked.size > 0 ? ` (${picked.size})` : ''}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto -mx-5 sm:mx-0">
        <table className="w-full min-w-[640px] text-[15px]">
          <thead>
            <tr className="bg-desk-sand text-desk-ink">
              <th className="w-12 px-4 py-2.5 text-left rounded-l-lg">
                <input
                  type="checkbox"
                  checked={allPicked}
                  onChange={() =>
                    setPicked(allPicked ? new Set() : new Set(visible.map((r) => r.emp.employee_id)))
                  }
                  aria-label="Select all"
                  className="w-4 h-4 accent-desk-teal"
                />
              </th>
              <th className="px-3 py-2.5 text-left font-semibold">Employee</th>
              <th className="px-3 py-2.5 text-center font-semibold">Scheduled days</th>
              <th className="px-3 py-2.5 text-center font-semibold">Days worked</th>
              <th className="px-3 py-2.5 text-center font-semibold">Paid leave</th>
              <th className="px-3 py-2.5 text-center font-semibold rounded-r-lg">Unpaid leave</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.emp.id} className="border-b border-desk-line/80 last:border-0">
                <td className="px-4 py-3">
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
                  <p className="text-xs text-slate-500">{r.emp.designation} · {r.emp.employee_id}</p>
                </td>
                <td className="px-3 py-3 text-center tabular-nums">{r.scheduled}</td>
                <td className="px-3 py-3 text-center tabular-nums">{fmtDays(r.worked)}</td>
                <td className="px-3 py-3 text-center tabular-nums">{fmtDays(r.paid)}</td>
                <td className={`px-3 py-3 text-center tabular-nums ${r.unpaid > 0 ? 'text-rose-700 font-semibold' : ''}`}>{fmtDays(r.unpaid)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Scheduled days exclude Sundays and company holidays. Approved leave later in the month is counted as planned.
      </p>
    </section>
  );
}

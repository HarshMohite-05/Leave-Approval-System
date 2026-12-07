'use client';

import React, { useMemo, useState } from 'react';
import { eachDayOfInterval, format, parseISO, subDays, startOfYear, startOfMonth, subMonths, differenceInCalendarDays } from 'date-fns';
import { User, LeaveRequest, Holiday, LeaveBalance, LeaveType } from '@/lib/types';
import { fmtRange } from '@/lib/leave-calendar';
import { TrendingUp, TrendingDown, Minus, CalendarMinus, Percent, Hourglass, Wallet, ChevronRight } from 'lucide-react';

type Employee = User & { balance?: LeaveBalance | null };

interface LeaveAnalyticsProps {
  leaves: LeaveRequest[];
  employees: Employee[];
  holidays: Holiday[];
}

type Period = '30D' | '90D' | 'YTD' | '12M';

const PERIOD_LABEL: Record<Period, string> = {
  '30D': 'Last 30 days',
  '90D': 'Last 90 days',
  YTD: 'Year to date',
  '12M': 'Last 12 months',
};

// Blue-family palette, fixed order per leave type (unpaid stands out in amber).
const TYPE_ORDER: LeaveType[] = ['CASUAL', 'SICK', 'COMP_OFF', 'UNPAID'];
const TYPE_COLOR: Record<LeaveType, string> = {
  CASUAL: '#1d4ed8',
  SICK: '#60a5fa',
  COMP_OFF: '#0ea5e9',
  UNPAID: '#f59e0b',
};
const TYPE_LABEL: Record<LeaveType, string> = {
  CASUAL: 'Casual',
  SICK: 'Sick',
  COMP_OFF: 'Comp-off',
  UNPAID: 'Unpaid (LOP)',
};

interface DayRecord {
  date: string;
  employee_id: string;
  type: LeaveType;
  weight: number;
}

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const pct = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`;
const fmtDays = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));
const initialsOf = (name: string) =>
  name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function periodRange(period: Period, today: Date): { from: Date; to: Date } {
  if (period === '30D') return { from: subDays(today, 29), to: today };
  if (period === '90D') return { from: subDays(today, 89), to: today };
  if (period === 'YTD') return { from: startOfYear(today), to: today };
  return { from: subDays(today, 364), to: today };
}

function countWorkingDays(from: Date, to: Date, holidaySet: Set<string>): number {
  if (from > to) return 0;
  return eachDayOfInterval({ start: from, end: to }).filter((d) => d.getDay() !== 0 && !holidaySet.has(ymd(d))).length;
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-white p-4 sm:p-5 rounded-2xl border border-desk-line shadow-sm min-w-0 ${className}`}>{children}</div>;
}

function Kpi({
  label,
  value,
  icon: Icon,
  sub,
  subClass = 'text-slate-500',
}: {
  label: string;
  value: React.ReactNode;
  icon: React.ElementType;
  sub?: React.ReactNode;
  subClass?: string;
}) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</span>
        <span className="w-9 h-9 rounded-xl bg-desk-tealSoft text-desk-teal flex items-center justify-center flex-shrink-0">
          <Icon className="w-[18px] h-[18px]" />
        </span>
      </div>
      <div className="mt-2 text-3xl font-extrabold text-desk-ink tabular-nums">{value}</div>
      {sub && <div className={`mt-1 text-xs font-medium flex items-center gap-1 ${subClass}`}>{sub}</div>}
    </Card>
  );
}

/** One balance line: "Casual  4 / 12 left" with a bar of what is used. */
function BalanceBar({ label, left, of, color }: { label: string; left: number; of: number; color: string }) {
  const used = Math.max(0, of - left);
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] text-slate-600">
        <span>{label}</span>
        <span className="tabular-nums">
          <strong className={left <= 0 && of > 0 ? 'text-rose-600' : 'text-desk-ink'}>{fmtDays(left)}</strong> / {fmtDays(of)} left
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden mt-1">
        <div className="h-full rounded-full" style={{ width: of ? `${Math.min(100, (used / of) * 100)}%` : '0%', background: color }} />
      </div>
    </div>
  );
}

export default function LeaveAnalytics({ leaves: allLeaves, employees: allEmployees, holidays }: LeaveAnalyticsProps) {
  const [period, setPeriod] = useState<Period>('90D');
  const [employeeId, setEmployeeId] = useState<string>('ALL');
  const [hoverMonth, setHoverMonth] = useState<number | null>(null);

  const staffOptions = useMemo(
    () => allEmployees.filter((e) => e.role !== 'DIRECTOR' && e.status === 'ACTIVE').sort((x, y) => x.name.localeCompare(y.name)),
    [allEmployees]
  );
  const selectedEmp = staffOptions.find((e) => e.employee_id === employeeId) || null;

  const a = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = ymd(today);
    const holidaySet = new Set(holidays.map((h) => h.date.split('T')[0]));
    const staff = selectedEmp ? [selectedEmp] : staffOptions;
    const staffIds = new Set(staff.map((e) => e.employee_id));
    const leaves = allLeaves.filter((l) => staffIds.has(l.employee_id));
    const headcount = Math.max(staff.length, 1);

    // Every approved leave expanded into its working days (Sundays and holidays excluded).
    const approved = leaves.filter((l) => l.status === 'APPROVED');
    const records: DayRecord[] = [];
    for (const l of approved) {
      try {
        const start = parseISO(l.start_date.split('T')[0]);
        const end = parseISO(l.end_date.split('T')[0]);
        if (start > end) continue;
        for (const d of eachDayOfInterval({ start, end })) {
          const key = ymd(d);
          if (d.getDay() === 0 || holidaySet.has(key)) continue;
          records.push({ date: key, employee_id: l.employee_id, type: l.leave_type, weight: l.is_half_day ? 0.5 : 1 });
        }
      } catch {
        /* skip malformed dates */
      }
    }
    const sum = (rs: DayRecord[]) => rs.reduce((s, r) => s + r.weight, 0);

    const { from, to } = periodRange(period, today);
    const fromStr = ymd(from);
    const toStr = ymd(to);
    const spanDays = differenceInCalendarDays(to, from) + 1;
    const prevTo = subDays(from, 1);
    const prevFrom = subDays(prevTo, spanDays - 1);
    const cur = records.filter((r) => r.date >= fromStr && r.date <= toStr);
    const prev = records.filter((r) => r.date >= ymd(prevFrom) && r.date <= ymd(prevTo));

    const daysTaken = sum(cur);
    const prevDaysTaken = sum(prev);
    const workingDays = countWorkingDays(from, to, holidaySet);
    const prevWorkingDays = countWorkingDays(prevFrom, prevTo, holidaySet);
    const absenceRate = workingDays ? daysTaken / (headcount * workingDays) : 0;
    const prevAbsenceRate = prevWorkingDays ? prevDaysTaken / (headcount * prevWorkingDays) : 0;

    const pending = leaves.filter((l) => l.status === 'PENDING');
    const oldestPendingHrs = pending.length ? Math.max(...pending.map((l) => (Date.now() - new Date(l.created_at).getTime()) / 36e5)) : null;
    const lopDays = sum(cur.filter((r) => r.type === 'UNPAID'));

    const mix = TYPE_ORDER.map((t) => ({ type: t, days: sum(cur.filter((r) => r.type === t)) }));

    // 12-month trend (independent of the period filter)
    const months = Array.from({ length: 12 }, (_, i) => startOfMonth(subMonths(today, 11 - i)));
    const trend = months.map((m) => {
      const key = format(m, 'yyyy-MM');
      const monthRecs = records.filter((r) => r.date.startsWith(key));
      const byType = Object.fromEntries(TYPE_ORDER.map((t) => [t, sum(monthRecs.filter((r) => r.type === t))])) as Record<LeaveType, number>;
      return { key, label: format(m, 'MMM'), year: format(m, 'yy'), byType, total: sum(monthRecs) };
    });
    const trendMax = Math.max(1, ...trend.map((t) => t.total));

    // Summary for every employee
    const summaries = staff
      .map((e) => {
        const mine = cur.filter((r) => r.employee_id === e.employee_id);
        const myLeaves = leaves.filter((l) => l.employee_id === e.employee_id);
        const byType = Object.fromEntries(TYPE_ORDER.map((t) => [t, sum(mine.filter((r) => r.type === t))])) as Record<LeaveType, number>;
        const b = e.balance;
        const bal = b
          ? {
              CASUAL: { left: b.cl_allocated - b.cl_used - b.cl_pending, of: b.cl_allocated },
              SICK: { left: b.sl_allocated - b.sl_used - b.sl_pending, of: b.sl_allocated },
              COMP_OFF: { left: b.co_allocated - b.co_used - b.co_pending, of: b.co_allocated },
            }
          : null;
        const past = myLeaves
          .filter((l) => l.status === 'APPROVED' && l.start_date.split('T')[0] <= todayStr)
          .sort((x, y) => y.start_date.localeCompare(x.start_date))[0];
        const next = myLeaves
          .filter((l) => (l.status === 'APPROVED' || l.status === 'PENDING') && l.start_date.split('T')[0] > todayStr)
          .sort((x, y) => x.start_date.localeCompare(y.start_date))[0];
        const onLeaveToday = myLeaves.some(
          (l) => l.status === 'APPROVED' && l.start_date.split('T')[0] <= todayStr && l.end_date.split('T')[0] >= todayStr
        );
        return {
          emp: e,
          days: sum(mine),
          byType,
          bal,
          pending: myLeaves.filter((l) => l.status === 'PENDING').length,
          lop: byType.UNPAID,
          past,
          next,
          onLeaveToday,
        };
      })
      .sort((x, y) => y.days - x.days || x.emp.name.localeCompare(y.emp.name));

    return { headcount: staff.length, workingDays, daysTaken, prevDaysTaken, absenceRate, prevAbsenceRate, pending, oldestPendingHrs, lopDays, mix, trend, trendMax, summaries };
  }, [allLeaves, staffOptions, selectedEmp, holidays, period]);

  const delta = (curV: number, prevV: number, fmt: (n: number) => string) => {
    if (!prevV && !curV) return { icon: Minus, text: 'No change vs previous period', cls: 'text-slate-500' };
    if (!prevV) return { icon: TrendingUp, text: 'None in previous period', cls: 'text-slate-500' };
    const d = curV - prevV;
    if (Math.abs(d) < 1e-9) return { icon: Minus, text: 'Same as previous period', cls: 'text-slate-500' };
    return d > 0
      ? { icon: TrendingUp, text: `${fmt(d)} more than previous period`, cls: 'text-rose-600' }
      : { icon: TrendingDown, text: `${fmt(-d)} fewer than previous period`, cls: 'text-emerald-600' };
  };
  const dDays = delta(a.daysTaken, a.prevDaysTaken, (n) => `${fmtDays(n)} days`);
  const dRate = delta(a.absenceRate, a.prevAbsenceRate, (n) => `${pct(n, 1)} pts`);
  const totalMix = a.mix.reduce((s, m) => s + m.days, 0);
  const ageText = (h: number) => (h < 24 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`);

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-white p-3 rounded-2xl border border-desk-line">
        <p className="text-sm text-slate-600 min-w-0">
          <strong className="text-desk-ink">{selectedEmp ? selectedEmp.name : 'Whole team'}</strong> ·{' '}
          {selectedEmp ? selectedEmp.designation : `${a.headcount} active staff`} · {a.workingDays} working days
        </p>
        <select
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
          aria-label="Employee"
          className="sm:ml-auto px-3 py-2 rounded-xl border border-desk-line bg-white text-sm font-semibold text-desk-ink focus:outline-none focus:ring-2 focus:ring-desk-teal/40"
        >
          <option value="ALL">All employees</option>
          {staffOptions.map((e) => (
            <option key={e.id} value={e.employee_id}>
              {e.name}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-desk-sand overflow-x-auto no-scrollbar" role="tablist" aria-label="Period">
          {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
            <button
              key={p}
              role="tab"
              aria-selected={period === p}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                period === p ? 'bg-desk-teal text-white shadow-sm' : 'text-slate-600 hover:text-desk-ink'
              }`}
            >
              {PERIOD_LABEL[p]}
            </button>
          ))}
        </div>
      </div>

      {/* The four numbers that matter */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Kpi
          label="Leave days taken"
          value={fmtDays(a.daysTaken)}
          icon={CalendarMinus}
          sub={
            <>
              <dDays.icon className="w-3.5 h-3.5" /> {dDays.text}
            </>
          }
          subClass={dDays.cls}
        />
        <Kpi
          label="Absence rate"
          value={pct(a.absenceRate, 1)}
          icon={Percent}
          sub={
            <>
              <dRate.icon className="w-3.5 h-3.5" /> {dRate.text}
            </>
          }
          subClass={dRate.cls}
        />
        <Kpi
          label="Pending requests"
          value={a.pending.length}
          icon={Hourglass}
          sub={a.oldestPendingHrs !== null ? `Oldest waiting ${ageText(a.oldestPendingHrs)}` : 'Nothing waiting'}
          subClass={a.oldestPendingHrs !== null && a.oldestPendingHrs > 48 ? 'text-rose-600' : 'text-slate-500'}
        />
        <Kpi label="Unpaid (LOP) days" value={fmtDays(a.lopDays)} icon={Wallet} sub={PERIOD_LABEL[period]} />
      </section>

      {/* Trend + mix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <h3 className="font-bold text-desk-ink">Leave days per month</h3>
          <p className="text-xs text-slate-500 mb-3">Last 12 months · approved working days, by type</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3 text-xs text-slate-600">
            {TYPE_ORDER.map((t) => (
              <span key={t} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: TYPE_COLOR[t] }} />
                {TYPE_LABEL[t]}
              </span>
            ))}
          </div>
          <div className="relative">
            <div className="flex items-end gap-1.5 sm:gap-2 h-44 border-b border-desk-line">
              {a.trend.map((m, i) => (
                <div
                  key={m.key}
                  className="relative flex-1 h-full flex flex-col justify-end"
                  onMouseEnter={() => setHoverMonth(i)}
                  onMouseLeave={() => setHoverMonth(null)}
                  onClick={() => setHoverMonth(hoverMonth === i ? null : i)}
                >
                  {hoverMonth === i && <div className="absolute inset-0 bg-desk-tealSoft/60 rounded-t-md" />}
                  <div className="relative flex flex-col-reverse gap-[2px] mx-auto w-full max-w-[28px]">
                    {TYPE_ORDER.filter((t) => m.byType[t] > 0).map((t, idx, arr) => (
                      <div
                        key={t}
                        style={{ height: `${(m.byType[t] / a.trendMax) * 168}px`, background: TYPE_COLOR[t] }}
                        className={idx === arr.length - 1 ? 'rounded-t-[4px]' : ''}
                      />
                    ))}
                  </div>
                  {hoverMonth === i && (
                    <div
                      className={`absolute bottom-full mb-2 z-10 w-36 bg-desk-navy text-white text-[11px] rounded-lg p-2.5 shadow-xl pointer-events-none ${
                        i > 8 ? 'right-0' : i < 3 ? 'left-0' : 'left-1/2 -translate-x-1/2'
                      }`}
                    >
                      <p className="font-bold mb-1">
                        {m.label} ’{m.year} · {fmtDays(m.total)} days
                      </p>
                      {TYPE_ORDER.map((t) => (
                        <p key={t} className="flex items-center justify-between gap-2">
                          <span>{TYPE_LABEL[t]}</span>
                          <span className="tabular-nums">{fmtDays(m.byType[t])}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-1.5 sm:gap-2 mt-1.5">
              {a.trend.map((m) => (
                <div key={m.key} className="flex-1 text-center text-[10px] text-slate-500">
                  {m.label}
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="font-bold text-desk-ink">Leave type mix</h3>
          <p className="text-xs text-slate-500 mb-4">{PERIOD_LABEL[period]} · share of days</p>
          {totalMix === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">No approved leave in this period.</p>
          ) : (
            <>
              <div className="flex h-3 rounded-full overflow-hidden gap-[2px] mb-4">
                {a.mix
                  .filter((m) => m.days > 0)
                  .map((m) => (
                    <div key={m.type} title={`${TYPE_LABEL[m.type]}: ${fmtDays(m.days)} days`} style={{ width: `${(m.days / totalMix) * 100}%`, background: TYPE_COLOR[m.type] }} />
                  ))}
              </div>
              <ul className="space-y-2.5">
                {a.mix.map((m) => (
                  <li key={m.type} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-slate-700">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ background: TYPE_COLOR[m.type] }} />
                      {TYPE_LABEL[m.type]}
                    </span>
                    <span className="tabular-nums text-desk-ink font-semibold">
                      {fmtDays(m.days)}d <span className="text-slate-400 font-normal">· {pct(m.days / totalMix)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      {/* Employee summaries */}
      <section>
        <div className="flex items-end justify-between gap-3 mb-3">
          <div>
            <h3 className="text-lg font-bold text-desk-ink">Employee summary</h3>
            <p className="text-xs text-slate-500">{PERIOD_LABEL[period]} · leave taken, balance left this year, and what is coming up</p>
          </div>
          {selectedEmp && (
            <button onClick={() => setEmployeeId('ALL')} className="text-sm font-semibold text-desk-teal hover:underline">
              Show everyone
            </button>
          )}
        </div>
        {a.summaries.length === 0 ? (
          <Card>
            <p className="py-6 text-center text-sm text-slate-500">No active employees.</p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
            {a.summaries.map((s) => (
              <Card key={s.emp.id} className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <span className={`w-11 h-11 rounded-full bg-gradient-to-br from-desk-teal to-desk-navy2 text-white font-bold flex items-center justify-center flex-shrink-0`}>
                    {initialsOf(s.emp.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-desk-ink truncate">{s.emp.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {s.emp.designation} · {s.emp.employee_id}
                    </p>
                  </div>
                  {s.onLeaveToday ? (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold whitespace-nowrap">On leave today</span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-desk-tealSoft text-desk-tealDark text-[11px] font-semibold">Working</span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-desk-sand py-2">
                    <p className="text-xl font-extrabold text-desk-ink tabular-nums">{fmtDays(s.days)}</p>
                    <p className="text-[11px] text-slate-500">days taken</p>
                  </div>
                  <div className="rounded-xl bg-desk-sand py-2">
                    <p className={`text-xl font-extrabold tabular-nums ${s.pending ? 'text-amber-600' : 'text-desk-ink'}`}>{s.pending}</p>
                    <p className="text-[11px] text-slate-500">pending</p>
                  </div>
                  <div className="rounded-xl bg-desk-sand py-2">
                    <p className={`text-xl font-extrabold tabular-nums ${s.lop ? 'text-rose-600' : 'text-desk-ink'}`}>{fmtDays(s.lop)}</p>
                    <p className="text-[11px] text-slate-500">unpaid</p>
                  </div>
                </div>

                {s.days > 0 && (
                  <div className="flex h-2 rounded-full overflow-hidden gap-[2px]" aria-label="Leave taken by type">
                    {TYPE_ORDER.filter((t) => s.byType[t] > 0).map((t) => (
                      <div key={t} title={`${TYPE_LABEL[t]}: ${fmtDays(s.byType[t])} days`} style={{ width: `${(s.byType[t] / s.days) * 100}%`, background: TYPE_COLOR[t] }} />
                    ))}
                  </div>
                )}

                {s.bal ? (
                  <div className="space-y-2">
                    <BalanceBar label="Casual" left={s.bal.CASUAL.left} of={s.bal.CASUAL.of} color={TYPE_COLOR.CASUAL} />
                    <BalanceBar label="Sick" left={s.bal.SICK.left} of={s.bal.SICK.of} color={TYPE_COLOR.SICK} />
                    {s.bal.COMP_OFF.of > 0 && <BalanceBar label="Comp-off" left={s.bal.COMP_OFF.left} of={s.bal.COMP_OFF.of} color={TYPE_COLOR.COMP_OFF} />}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No balance record for this year.</p>
                )}

                <div className="mt-auto pt-3 border-t border-desk-line text-xs text-slate-600 space-y-1">
                  <p className="flex justify-between gap-2">
                    <span>Last leave</span>
                    <span className="font-semibold text-desk-ink">{s.past ? fmtRange(s.past.start_date, s.past.end_date) : '—'}</span>
                  </p>
                  <p className="flex justify-between gap-2">
                    <span>Next leave</span>
                    <span className="font-semibold text-desk-ink">
                      {s.next ? (
                        <>
                          {fmtRange(s.next.start_date, s.next.end_date)}
                          {s.next.status === 'PENDING' && <span className="text-amber-600 font-medium"> · pending</span>}
                        </>
                      ) : (
                        '—'
                      )}
                    </span>
                  </p>
                </div>

                {!selectedEmp && (
                  <button
                    onClick={() => {
                      setEmployeeId(s.emp.employee_id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-sm font-semibold text-desk-teal inline-flex items-center gap-1 hover:underline self-start"
                  >
                    View {s.emp.name.split(' ')[0]}&rsquo;s analytics <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

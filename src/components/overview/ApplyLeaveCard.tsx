'use client';

import React, { useMemo, useState } from 'react';
import { User, LeaveBalance, LeaveRequest, Holiday, LeaveType, HalfDayPeriod } from '@/lib/types';
import { calculateWorkingDays, isSameDayLeave, checkTechnicianOverlap } from '@/lib/date-utils';
import { fmtDays } from '@/lib/leave-calendar';
import { CalendarDays, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface ApplyLeaveCardProps {
  currentUser: User;
  balance: LeaveBalance | null;
  allActiveLeaves: LeaveRequest[];
  holidays: Holiday[];
  onSubmitted: () => void;
  title?: string;
}

export default function ApplyLeaveCard({
  currentUser,
  balance,
  allActiveLeaves,
  holidays,
  onSubmitted,
  title = 'Employee portal',
}: ApplyLeaveCardProps) {
  const todayStr = new Date().toISOString().split('T')[0];
  const [leaveType, setLeaveType] = useState<LeaveType>('CASUAL');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayPeriod, setHalfDayPeriod] = useState<HalfDayPeriod>('FIRST_HALF');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Remaining days per type, straight from the balance record (allocated − used − locked in pending)
  const remaining = useMemo(() => {
    if (!balance) return null;
    return {
      CASUAL: { left: balance.cl_allocated - balance.cl_used - balance.cl_pending, of: balance.cl_allocated },
      SICK: { left: balance.sl_allocated - balance.sl_used - balance.sl_pending, of: balance.sl_allocated },
      COMP_OFF: { left: balance.co_allocated - balance.co_used - balance.co_pending, of: balance.co_allocated },
    } as Record<'CASUAL' | 'SICK' | 'COMP_OFF', { left: number; of: number }>;
  }, [balance]);

  const effectiveEnd = isHalfDay ? startDate : endDate;
  const days = useMemo(
    () => calculateWorkingDays(startDate, effectiveEnd, isHalfDay, holidays.map((h) => h.date)),
    [startDate, effectiveEnd, isHalfDay, holidays]
  );
  const available = leaveType === 'UNPAID' || !remaining ? Infinity : remaining[leaveType].left;
  const insufficient = leaveType !== 'UNPAID' && days > available;
  const sameDay = isSameDayLeave(startDate);
  const overlap = useMemo(
    () => checkTechnicianOverlap(currentUser.employee_id, startDate, effectiveEnd, allActiveLeaves),
    [currentUser.employee_id, startDate, effectiveEnd, allActiveLeaves]
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (effectiveEnd < startDate) return setError('End date is before the start date.');
    if (days <= 0) return setError('These dates are only Sundays or company holidays — no leave is needed.');
    if (insufficient)
      return setError(`Only ${fmtDays(available)} day(s) of this leave left. Choose another type or Unpaid leave (LOP).`);
    if (!reason.trim()) return setError('Please add a reason.');

    setSubmitting(true);
    try {
      const res = await fetch('/api/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: currentUser.id,
          leave_type: leaveType,
          start_date: startDate,
          end_date: effectiveEnd,
          is_half_day: isHalfDay,
          half_day_period: isHalfDay ? halfDayPeriod : null,
          reason: reason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to submit leave request');
      } else {
        setSuccess(`Request for ${fmtDays(days)} day(s) sent for approval.`);
        setReason('');
        setIsHalfDay(false);
        onSubmitted();
      }
    } catch (err: any) {
      setError(err.message || 'Error submitting leave request');
    } finally {
      setSubmitting(false);
    }
  };

  const field =
    'w-full h-11 px-3.5 rounded-lg border border-desk-line bg-white text-[15px] text-desk-ink focus:outline-none focus:ring-2 focus:ring-desk-teal/40 focus:border-desk-teal';

  const typeOption = (t: LeaveType, label: string) => {
    if (t === 'UNPAID' || !remaining) return <option value={t}>{label}</option>;
    const r = remaining[t];
    return (
      <option value={t} disabled={r.left <= 0}>
        {label} · {fmtDays(r.left)} of {fmtDays(r.of)} left
      </option>
    );
  };

  return (
    <section className="rounded-2xl border border-desk-line bg-desk-tealSoft/70 p-5 sm:p-6 h-full">
      <h2 className="text-2xl font-bold text-desk-ink">{title}</h2>
      <p className="text-lg font-semibold text-desk-ink mt-1 mb-4">Apply for leave</p>

      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select value={leaveType} onChange={(e) => setLeaveType(e.target.value as LeaveType)} className={field} aria-label="Leave type">
            {typeOption('CASUAL', 'Casual leave')}
            {typeOption('SICK', 'Sick leave')}
            {(remaining?.COMP_OFF.of ?? 0) > 0 && typeOption('COMP_OFF', 'Comp-off')}
            {typeOption('UNPAID', 'Unpaid leave (LOP)')}
          </select>

          <div className={`${field} flex items-center gap-2 !px-3`}>
            <CalendarDays className="w-4 h-4 text-slate-500 flex-shrink-0" />
            <input
              type="date"
              value={startDate}
              min={todayStr}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (e.target.value > endDate) setEndDate(e.target.value);
              }}
              aria-label="From date"
              className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
            />
            {!isHalfDay && (
              <>
                <span className="text-slate-400">–</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  aria-label="To date"
                  className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
                />
              </>
            )}
          </div>
        </div>

        {/* Half-day option */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-desk-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isHalfDay}
              onChange={(e) => setIsHalfDay(e.target.checked)}
              className="w-4 h-4 rounded accent-desk-teal"
            />
            Half day
          </label>
          {isHalfDay && (
            <div className="inline-flex rounded-lg border border-desk-line bg-white p-0.5 text-xs font-semibold" role="radiogroup" aria-label="Which half">
              {(['FIRST_HALF', 'SECOND_HALF'] as HalfDayPeriod[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={halfDayPeriod === p}
                  onClick={() => setHalfDayPeriod(p)}
                  className={`px-3 py-1.5 rounded-md ${halfDayPeriod === p ? 'bg-desk-teal text-white' : 'text-slate-600'}`}
                >
                  {p === 'FIRST_HALF' ? 'First half' : 'Second half'}
                </button>
              ))}
            </div>
          )}
          <span className="ml-auto text-sm text-slate-600">
            {days > 0 ? (
              <>
                <strong className="text-desk-ink">{fmtDays(days)}</strong> working day{days === 1 ? '' : 's'}
              </>
            ) : (
              'No working days selected'
            )}
          </span>
        </div>

        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" className={field} aria-label="Reason" />

        {(insufficient || sameDay || overlap.hasOverlap) && !error && (
          <div className="space-y-1 text-xs">
            {insufficient && (
              <p className="flex items-center gap-1.5 text-rose-700">
                <AlertTriangle className="w-3.5 h-3.5" /> Only {fmtDays(available)} day(s) of this leave left.
              </p>
            )}
            {sameDay && (
              <p className="flex items-center gap-1.5 text-amber-800">
                <AlertTriangle className="w-3.5 h-3.5" /> Starts today — this will be flagged as a same-day request.
              </p>
            )}
            {overlap.hasOverlap && (
              <p className="flex items-center gap-1.5 text-rose-700">
                <AlertTriangle className="w-3.5 h-3.5" /> The other technician is also off on these dates.
              </p>
            )}
          </div>
        )}
        {error && <p className="text-sm text-rose-700">{error}</p>}
        {success && (
          <p className="text-sm text-desk-teal flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> {success}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-lg bg-desk-teal hover:bg-desk-tealDark disabled:opacity-60 text-white font-semibold transition-colors"
        >
          {submitting ? 'Submitting…' : 'Submit request'}
        </button>
      </form>
    </section>
  );
}

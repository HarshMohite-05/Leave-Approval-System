import { eachDayOfInterval, endOfMonth, format, parseISO, startOfMonth } from 'date-fns';
import { Holiday, LeaveRequest } from './types';

export const ymd = (d: Date) => format(d, 'yyyy-MM-dd');

export function holidaySetOf(holidays: Holiday[]): Set<string> {
  return new Set(holidays.map((h) => h.date.split('T')[0]));
}

/** A working day is any day except Sunday and company holidays (same rule as balance deduction). */
export function isWorkingDay(d: Date, holidaySet: Set<string>): boolean {
  return d.getDay() !== 0 && !holidaySet.has(ymd(d));
}

export function workingDaysOfMonth(month: Date, holidaySet: Set<string>): Date[] {
  return eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) }).filter((d) =>
    isWorkingDay(d, holidaySet)
  );
}

export interface LeaveDay {
  date: string;
  leave: LeaveRequest;
  /** 1 for a full day, 0.5 for a half day */
  weight: number;
}

/** Expands a leave into the working days it consumes (half-day leaves weigh 0.5). */
export function expandLeave(leave: LeaveRequest, holidaySet: Set<string>): LeaveDay[] {
  try {
    const start = parseISO(leave.start_date.split('T')[0]);
    const end = parseISO(leave.end_date.split('T')[0]);
    if (start > end) return [];
    return eachDayOfInterval({ start, end })
      .filter((d) => isWorkingDay(d, holidaySet))
      .map((d) => ({ date: ymd(d), leave, weight: leave.is_half_day ? 0.5 : 1 }));
  } catch {
    return [];
  }
}

/** Map of yyyy-MM-dd -> leave-days for the given leaves, limited to one month. */
export function leaveDaysByDate(leaves: LeaveRequest[], month: Date, holidaySet: Set<string>): Map<string, LeaveDay[]> {
  const prefix = format(month, 'yyyy-MM');
  const map = new Map<string, LeaveDay[]>();
  for (const l of leaves) {
    for (const d of expandLeave(l, holidaySet)) {
      if (!d.date.startsWith(prefix)) continue;
      const list = map.get(d.date) || [];
      list.push(d);
      map.set(d.date, list);
    }
  }
  return map;
}

export const fmtDays = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));

/** "8–9 Dec", "10 Dec", "30 Nov – 2 Dec" */
export function fmtRange(start: string, end: string): string {
  try {
    const s = parseISO(start.split('T')[0]);
    const e = parseISO(end.split('T')[0]);
    if (ymd(s) === ymd(e)) return format(s, 'd MMM');
    if (s.getMonth() === e.getMonth()) return `${format(s, 'd')}–${format(e, 'd MMM')}`;
    return `${format(s, 'd MMM')} – ${format(e, 'd MMM')}`;
  } catch {
    return `${start} – ${end}`;
  }
}

export const LEAVE_TYPE_LABEL: Record<string, string> = {
  CASUAL: 'Casual leave',
  SICK: 'Sick leave',
  COMP_OFF: 'Comp-off',
  UNPAID: 'Unpaid leave (LOP)',
};

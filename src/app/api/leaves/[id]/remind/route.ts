import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { LeaveRequest, User } from '@/lib/types';
import { NotificationService } from '@/lib/notifications';
import { WebPushService } from '@/lib/web-push';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/** created_at is a UTC TIMESTAMP: a Date (Postgres driver) or "YYYY-MM-DD HH:MM:SS" text (SQLite). */
function toUtcMillis(v: string | Date): number {
  if (v instanceof Date) return v.getTime();
  const raw = String(v).trim();
  if (/[zZ]|[+-]\d\d:?\d\d$/.test(raw)) return new Date(raw).getTime();
  return new Date(raw.replace(' ', 'T') + 'Z').getTime();
}

/** One reminder per request per hour, so Directors are not spammed. */
const COOLDOWN_MINUTES = 60;

/**
 * POST /api/leaves/:id/remind  { caller_id }
 * Admin (or a Director) nudges the Directors to decide a pending leave request.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { caller_id } = await req.json().catch(() => ({}));
    if (!caller_id) return NextResponse.json({ error: 'caller_id is required' }, { status: 400 });

    const caller = (await db.prepare('SELECT * FROM users WHERE id = ?').get(caller_id)) as User | undefined;
    if (!caller) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    if (caller.role !== 'ADMIN' && caller.role !== 'DIRECTOR') {
      return NextResponse.json({ error: 'Only the Admin can send reminders to the Directors.' }, { status: 403 });
    }

    const leave = (await db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(params.id)) as LeaveRequest | undefined;
    if (!leave) return NextResponse.json({ error: 'Leave request not found' }, { status: 404 });
    if (leave.status !== 'PENDING') {
      return NextResponse.json({ error: `This request is already ${leave.status.toLowerCase()}.` }, { status: 400 });
    }

    const last = (await db
      .prepare("SELECT created_at FROM notifications WHERE type = 'LEAVE_REMINDER' AND leave_request_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(leave.id)) as { created_at: string | Date } | undefined;
    if (last) {
      const sentAt = toUtcMillis(last.created_at);
      const minutesAgo = (Date.now() - sentAt) / 60000;
      if (Number.isFinite(minutesAgo) && minutesAgo < COOLDOWN_MINUTES) {
        const wait = Math.max(1, Math.ceil(COOLDOWN_MINUTES - minutesAgo));
        return NextResponse.json(
          { error: `Directors were already reminded ${Math.max(1, Math.round(minutesAgo))} min ago. You can remind again in ${wait} min.` },
          { status: 429 }
        );
      }
    }

    const directors = (await db
      .prepare("SELECT employee_id FROM users WHERE role = 'DIRECTOR' AND status = 'ACTIVE'")
      .all()) as { employee_id: string }[];
    const targets = directors.map((d) => d.employee_id);
    if (!targets.length) return NextResponse.json({ error: 'No active Directors to remind.' }, { status: 400 });

    const days = `${leave.total_days} day${leave.total_days === 1 ? '' : 's'}`;
    const dates = leave.start_date === leave.end_date ? leave.start_date : `${leave.start_date} to ${leave.end_date}`;
    await NotificationService.dispatch({
      type: 'LEAVE_REMINDER',
      targetUserIds: targets,
      title: `⏰ Reminder: ${leave.employee_name}'s leave is waiting for your decision`,
      message: `${caller.name} is asking you to review ${leave.employee_name}'s ${leave.leave_type.toLowerCase()} leave (${days}, ${dates}). Reason: "${leave.reason}".`,
      leaveRequestId: leave.id,
      metadata: { reminded_by: caller.name },
    });

    await WebPushService.sendPushToUsers(targets, {
      title: `⏰ Approval pending: ${leave.employee_name}`,
      body: `${caller.name} sent a reminder: ${days} ${leave.leave_type.toLowerCase()} leave (${dates}) is waiting for your decision.`,
      url: '/',
      tag: `leave-remind-${leave.id}`,
    }).catch((err) => console.error('[remind] push failed:', err));

    return NextResponse.json({ success: true, reminded: targets.length });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to send reminder' }, { status: 500 });
  }
}

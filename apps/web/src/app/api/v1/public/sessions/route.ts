import { NextRequest, NextResponse } from 'next/server';
import { getServerContext, handleApiError } from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const chamberId = req.nextUrl.searchParams.get('chamberId') ?? undefined;
    const daysParam = req.nextUrl.searchParams.get('days');
    const days = daysParam ? Number.parseInt(daysParam, 10) : 30;

    const allSessions = await ctx.scheduleService.ensureUpcomingSessions(
      DEMO_DOCTOR_ID,
      Number.isFinite(days) ? days : 30,
    );

    const sessions = allSessions
      .filter(
        (s) =>
          s.status !== 'cancelled' && (!chamberId || s.chamberId === chamberId),
      )
      .map((s) => ({
        id: s.id,
        chamberId: s.chamberId,
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        onlineCapacity: s.onlineCapacity,
        walkInCapacity: s.walkInCapacity,
        capacity: s.capacity,
        onlineBooked: s.onlineBooked,
        walkInBooked: s.walkInBooked,
        booked: s.booked,
        currentSerial: s.currentSerial,
        delayMinutes: s.delayMinutes,
        status: s.status,
      }));

    return NextResponse.json({ sessions });
  } catch (err) {
    return handleApiError(err);
  }
}

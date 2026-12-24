import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';
import type { AddHolidayInput } from '@/server/services/schedule-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const overview = await ctx.scheduleService.getScheduleOverview(
      actor.doctorId,
    );
    return NextResponse.json({
      holidays: overview.holidays,
      chambers: overview.chambers,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = await parseJsonBody<AddHolidayInput>(req);
    const result = await ctx.scheduleService.addHoliday(actor, body);
    return NextResponse.json(result, {
      status: result.action === 'preview' ? 200 : 201,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

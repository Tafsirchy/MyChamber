import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';
import type {
  SaveScheduleExceptionInput,
  SaveWeeklyRuleInput,
} from '@/server/services/schedule-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const overview = await ctx.scheduleService.getScheduleOverview(
      actor.doctorId,
    );
    return NextResponse.json(overview);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = await parseJsonBody<
      SaveWeeklyRuleInput | (SaveScheduleExceptionInput & { kind: 'exception' })
    >(req);
    if (
      body &&
      typeof body === 'object' &&
      'kind' in body &&
      body.kind === 'exception'
    ) {
      const result = await ctx.scheduleService.saveException(actor, body);
      return NextResponse.json(result, { status: 201 });
    }
    const result = await ctx.scheduleService.saveWeeklyRule(
      actor,
      body as SaveWeeklyRuleInput,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

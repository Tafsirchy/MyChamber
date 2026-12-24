import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ProcessRemindersActionSchema = z.object({
  action: z.literal('process_due'),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const limitParam = req.nextUrl.searchParams.get('limit');
    const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : 50;
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 200)
        : 50;

    const outbox = await ctx.reminderService.getOutbox(actor, limit);
    return NextResponse.json(outbox);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = await parseJsonBody(req);
    ProcessRemindersActionSchema.parse(body);

    const result = await ctx.reminderService.processDue(actor, new Date());
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

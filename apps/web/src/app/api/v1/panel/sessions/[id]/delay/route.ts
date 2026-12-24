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

const DelayBodySchema = z.object({
  delayMinutes: z.number().int().min(0).max(360),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = DelayBodySchema.parse(await parseJsonBody(req));
    const result = await ctx.queueService.delaySession(
      id,
      body.delayMinutes,
      actor,
    );
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

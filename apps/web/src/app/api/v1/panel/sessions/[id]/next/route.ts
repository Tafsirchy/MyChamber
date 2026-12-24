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

const NextBodySchema = z.object({
  callBookedAnyway: z.boolean().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = NextBodySchema.parse(await parseJsonBody(req));
    const result = await ctx.queueService.next(id, actor, body);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

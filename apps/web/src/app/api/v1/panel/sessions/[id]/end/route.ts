import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';
import type { EndSessionInput } from '@/server/services/queue-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = await parseJsonBody<EndSessionInput>(req);
    const result = await ctx.queueService.endSession(id, body, actor);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

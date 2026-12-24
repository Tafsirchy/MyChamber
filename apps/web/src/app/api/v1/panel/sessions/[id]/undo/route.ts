import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  requireActor,
} from '@/server/context';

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
    const result = await ctx.queueService.undo(id, actor);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

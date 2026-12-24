import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  requireActor,
} from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const chamberId = req.nextUrl.searchParams.get('chamberId') ?? undefined;
    const workspace = await ctx.queueService.getTodayWorkspace(actor, chamberId);
    return NextResponse.json(workspace);
  } catch (err) {
    return handleApiError(err);
  }
}

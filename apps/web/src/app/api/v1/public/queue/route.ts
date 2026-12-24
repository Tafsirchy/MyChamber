import { NextRequest, NextResponse } from 'next/server';
import { getServerContext, handleApiError } from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const chamberId = req.nextUrl.searchParams.get('chamberId') ?? undefined;
    const queue = await ctx.queueService.getWaitingRoomQueue(
      DEMO_DOCTOR_ID,
      chamberId,
    );
    return NextResponse.json(queue);
  } catch (err) {
    return handleApiError(err);
  }
}

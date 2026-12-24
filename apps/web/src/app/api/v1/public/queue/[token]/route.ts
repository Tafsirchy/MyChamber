import { NextRequest, NextResponse } from 'next/server';
import { getServerContext, handleApiError } from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const ctx = getServerContext();
    const queue = await ctx.queueService.getPublicQueueStatus(
      DEMO_DOCTOR_ID,
      token,
    );
    return NextResponse.json(queue);
  } catch (err) {
    return handleApiError(err);
  }
}

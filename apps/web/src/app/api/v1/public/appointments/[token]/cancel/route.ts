import { NextRequest, NextResponse } from 'next/server';
import { getServerContext, handleApiError } from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const ctx = getServerContext();
    const result = await ctx.bookingService.cancelByToken(
      token,
      DEMO_DOCTOR_ID,
    );
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

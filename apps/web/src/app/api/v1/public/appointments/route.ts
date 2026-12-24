import { NextRequest, NextResponse } from 'next/server';
import type { OnlineBookingInput } from '@mychamber/shared';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
} from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await parseJsonBody<OnlineBookingInput>(req);
    const ctx = getServerContext();
    const result = await ctx.bookingService.createOnlineBooking(
      body,
      DEMO_DOCTOR_ID,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

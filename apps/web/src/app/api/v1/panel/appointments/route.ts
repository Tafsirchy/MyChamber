import { NextRequest, NextResponse } from 'next/server';
import type { PanelBookingInput } from '@mychamber/shared';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = await parseJsonBody<PanelBookingInput>(req);
    const result = await ctx.bookingService.createPanelBooking(body, actor);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

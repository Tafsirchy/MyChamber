import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
} from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ chamberSlug: string }> },
) {
  try {
    const { chamberSlug } = await context.params;
    const ctx = getServerContext();
    const info = await ctx.doorQrService.getDoorChamberInfo(
      chamberSlug,
      DEMO_DOCTOR_ID,
    );
    return NextResponse.json(info);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ chamberSlug: string }> },
) {
  try {
    const { chamberSlug } = await context.params;
    const ctx = getServerContext();
    const body = await parseJsonBody(req);
    const result = await ctx.doorQrService.submitDoorRequest(
      chamberSlug,
      body,
      DEMO_DOCTOR_ID,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

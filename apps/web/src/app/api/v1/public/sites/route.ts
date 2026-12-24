import { NextResponse } from 'next/server';
import { getServerContext, handleApiError } from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const ctx = getServerContext();
    await ctx.scheduleService.ensureUpcomingSessions(DEMO_DOCTOR_ID, 30);
    const data = await ctx.contentService.getPublicSiteData(DEMO_DOCTOR_ID);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

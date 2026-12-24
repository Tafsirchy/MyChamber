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
    const overview = await ctx.contentService.getDoctorOverview(actor);
    return NextResponse.json(overview);
  } catch (err) {
    return handleApiError(err);
  }
}

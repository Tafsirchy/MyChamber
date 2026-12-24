import { NextRequest, NextResponse } from 'next/server';
import { getDhakaTodayDate } from '@/components/site/formatters';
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
    const date = req.nextUrl.searchParams.get('date') ?? getDhakaTodayDate();
    const chamberId = req.nextUrl.searchParams.get('chamberId') ?? undefined;
    const summary = await ctx.patientFeeService.getDailyCashSummary(
      actor,
      date,
      chamberId,
    );
    return NextResponse.json({ summary });
  } catch (err) {
    return handleApiError(err);
  }
}

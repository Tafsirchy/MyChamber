import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';
import type { AddVisitNoteInput } from '@/server/services/patient-fee-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = await parseJsonBody<AddVisitNoteInput>(req);
    const result = await ctx.patientFeeService.addVisitNote(actor, body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';
import type { CreateFamilyMemberInput } from '@/server/services/patient-fee-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const query =
      req.nextUrl.searchParams.get('q') ??
      req.nextUrl.searchParams.get('query') ??
      '';
    const patients = await ctx.patientFeeService.searchByPhoneOrNo(
      actor.doctorId,
      query,
      actor,
    );
    return NextResponse.json({ patients });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = await parseJsonBody<CreateFamilyMemberInput>(req);
    const patient = await ctx.patientFeeService.createFamilyMember(
      actor,
      body,
    );
    return NextResponse.json({ patient }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

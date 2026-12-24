import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
} from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface SignUploadBody {
  doctorId?: string;
  bookingToken?: string;
  fileName?: string;
  mimeType?: string;
  size?: number;
}

export async function POST(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const body = await parseJsonBody<SignUploadBody>(req);
    const result = await ctx.reportService.createSignedUpload({
      doctorId: body.doctorId || DEMO_DOCTOR_ID,
      bookingToken: body.bookingToken ?? '',
      fileName: body.fileName ?? '',
      mimeType: body.mimeType ?? '',
      size: typeof body.size === 'number' ? body.size : Number(body.size),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

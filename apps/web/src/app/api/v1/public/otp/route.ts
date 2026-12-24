import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
} from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const OtpRequestBodySchema = z.object({
  phone: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = OtpRequestBodySchema.parse(await parseJsonBody(req));
    const ctx = getServerContext();
    const result = await ctx.bookingService.requestOtp(
      body.phone,
      DEMO_DOCTOR_ID,
    );
    return NextResponse.json(
      {
        challengeId: result.challengeId,
        phone: result.phone,
        expiresAt: result.expiresAt,
        previewCode: result.code,
        notification: result.notification,
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}

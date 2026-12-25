import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DomainError,
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const TestEmailBodySchema = z.object({
  to: z.string().trim().email('Enter a valid recipient email address.').optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);

    if (actor.role !== 'doctor' && actor.role !== 'super_admin') {
      throw new DomainError(
        'FORBIDDEN',
        'Doctor permissions are required to send a test email.',
        403,
      );
    }

    const body = await parseJsonBody(req);
    const parsed = TestEmailBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid email address.',
        400,
      );
    }

    const state = await ctx.store.read();
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const recipientEmail = parsed.data.to ?? doctor.email;
    if (!recipientEmail) {
      throw new DomainError(
        'EMAIL_REQUIRED',
        'Set a notification email address before sending a test email.',
        400,
      );
    }

    const notification = await ctx.emailAdapter.sendEmail({
      doctorId: actor.doctorId,
      recipientEmail,
      subject: `MyChamber Test Email — ${doctor.name.en}`,
      template: 'test_email',
      message: `This is a test email from MyChamber (${ctx.emailAdapter.mode === 'resend' ? 'Resend Live' : 'Simulated Local Outbox'}).\n\nYour email notifications are active for booking confirmations, cancellations, lab report alerts, delay notices, leave notices, and daily closing summaries.`,
      doctorName: doctor.name.en,
      actionUrl: '/panel/settings',
      actionLabel: 'Open Chamber Settings',
      isDemo: doctor.isDemo,
    });

    return NextResponse.json({
      mode: ctx.emailAdapter.mode,
      notification,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

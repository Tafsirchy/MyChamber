import { NextRequest, NextResponse } from 'next/server';
import {
  DomainError,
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

    if (actor.role !== 'doctor' && actor.role !== 'super_admin') {
      throw new DomainError(
        'FORBIDDEN',
        'Doctor permissions are required to view the email outbox.',
        403,
      );
    }

    const rawLimit = req.nextUrl.searchParams.get('limit');
    const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : 30;
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 100)
        : 30;

    const notifications = await ctx.emailAdapter.getEmailOutbox(
      actor.doctorId,
      limit,
    );
    const state = await ctx.store.read();
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);

    return NextResponse.json({
      mode: ctx.emailAdapter.mode,
      doctorEmail: doctor?.email ?? null,
      notifications,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

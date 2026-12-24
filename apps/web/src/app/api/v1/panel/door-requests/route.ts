import { NextRequest, NextResponse } from 'next/server';
import { DoorRequestStatusSchema, type DoorRequestStatus } from '@mychamber/shared';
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
    const chamberId = req.nextUrl.searchParams.get('chamberId') ?? undefined;
    const rawStatus = req.nextUrl.searchParams.get('status') ?? 'pending_door';

    let status: DoorRequestStatus | 'all' = 'pending_door';
    if (rawStatus === 'all') {
      status = 'all';
    } else {
      const parsed = DoorRequestStatusSchema.safeParse(rawStatus);
      if (!parsed.success) {
        throw new DomainError(
          'INVALID_STATUS',
          'Status must be pending_door, approved, rejected, or all.',
          400,
        );
      }
      status = parsed.data;
    }

    const doorRequests = await ctx.doorQrService.listDoorRequests(actor, {
      chamberId,
      status,
    });
    return NextResponse.json({ doorRequests });
  } catch (err) {
    return handleApiError(err);
  }
}

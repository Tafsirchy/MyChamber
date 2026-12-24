import { NextRequest, NextResponse } from 'next/server';
import { AppointmentStatusSchema } from '@mychamber/shared';
import { z } from 'zod';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PatchAppointmentBodySchema = z.union([
  z.object({
    action: z.literal('skip'),
  }),
  z.object({
    action: z.literal('priority'),
    reason: z.string().min(1),
  }),
  z.object({
    action: z.literal('transition').optional(),
    status: AppointmentStatusSchema,
  }),
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = PatchAppointmentBodySchema.parse(await parseJsonBody(req));

    if ('action' in body && body.action === 'skip') {
      const result = await ctx.queueService.skip(id, actor);
      return NextResponse.json(result);
    }

    if ('action' in body && body.action === 'priority') {
      const result = await ctx.queueService.setPriority(
        id,
        body.reason,
        actor,
      );
      return NextResponse.json(result);
    }

    const result = await ctx.queueService.transitionAppointment(
      id,
      body.status,
      actor,
    );
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

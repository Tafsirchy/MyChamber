import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CancelSessionBodySchema = z.object({
  message: z.string().trim().max(500).optional().default(''),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = CancelSessionBodySchema.parse(await parseJsonBody(req));
    const result = await ctx.queueService.cancelSession(
      id,
      body.message,
      actor,
    );
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

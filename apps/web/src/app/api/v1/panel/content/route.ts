import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const workspace = await ctx.contentService.getContentWorkspace(actor);
    return NextResponse.json(workspace);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = await parseJsonBody<Record<string, unknown>>(req);

    if ('preset' in body && Object.keys(body).length === 1) {
      const result = await ctx.contentService.updateThemePreset(
        actor,
        body.preset,
      );
      return NextResponse.json(result);
    }

    const result = await ctx.contentService.updateContentItem(actor, body);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

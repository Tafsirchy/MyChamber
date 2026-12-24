import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  parseJsonBody,
  requireActor,
} from '@/server/context';
import type { UpdateSettingsInput } from '@/server/services/content-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const settings = await ctx.contentService.getSettings(actor);
    return NextResponse.json(settings);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);
    const body = await parseJsonBody<UpdateSettingsInput>(req);
    const settings = await ctx.contentService.updateSettings(actor, body);
    return NextResponse.json(settings);
  } catch (err) {
    return handleApiError(err);
  }
}

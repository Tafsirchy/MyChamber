import { NextRequest, NextResponse } from 'next/server';
import { DEMO_ACCOUNTS } from '@/server/adapters/auth-adapter';
import { getServerContext, handleApiError } from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await ctx.authAdapter.getSession(req);
    return NextResponse.json({
      authenticated: Boolean(actor),
      actor,
      demoAccounts: Object.values(DEMO_ACCOUNTS),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

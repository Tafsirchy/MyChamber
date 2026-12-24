import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { DEMO_ACCOUNTS } from '@/server/adapters/auth-adapter';
import {
  DomainError,
  getServerContext,
  handleApiError,
  parseJsonBody,
} from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LoginBodySchema = z.object({
  accountId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = LoginBodySchema.parse(await parseJsonBody(req));
    if (!DEMO_ACCOUNTS[body.accountId]) {
      throw new DomainError(
        'INVALID_ACCOUNT',
        `Unknown demo account '${body.accountId}'.`,
        401,
      );
    }

    const ctx = getServerContext();
    const cookieValue = ctx.authAdapter.createSessionCookie(body.accountId);
    const actor = await ctx.authAdapter.getActorFromCookie(cookieValue);
    if (!actor) {
      throw new DomainError(
        'LOGIN_FAILED',
        'Membership for this account is inactive or missing.',
        401,
      );
    }

    const response = NextResponse.json({
      authenticated: true,
      actor,
      demoAccounts: Object.values(DEMO_ACCOUNTS),
    });
    const isHttps =
      req.nextUrl.protocol === 'https:' ||
      req.headers.get('x-forwarded-proto') === 'https';

    response.cookies.set({
      name: ctx.authAdapter.cookieName,
      value: cookieValue,
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}

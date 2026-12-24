import { NextResponse } from 'next/server';
import { getServerContext } from '@/server/context';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST() {
  const ctx = getServerContext();
  const response = NextResponse.json({ ok: true, authenticated: false });
  response.cookies.set({
    name: ctx.authAdapter.cookieName,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}

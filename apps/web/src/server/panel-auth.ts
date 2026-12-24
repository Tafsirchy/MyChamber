import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Actor } from '@/server/adapters/types';
import { getServerContext } from '@/server/context';

/**
 * Reads the authenticated panel actor from the incoming request cookies, or returns null.
 */
export async function getPanelActorFromCookies(): Promise<Actor | null> {
  const cookieStore = await cookies();
  const ctx = getServerContext();
  return ctx.authAdapter.getSession({ cookies: cookieStore });
}

/**
 * Enforces panel authentication on protected server pages by redirecting unauthenticated requests to /panel/login.
 */
export async function requirePanelActor(): Promise<Actor> {
  const actor = await getPanelActorFromCookies();
  if (!actor) {
    redirect('/panel/login');
  }
  return actor;
}

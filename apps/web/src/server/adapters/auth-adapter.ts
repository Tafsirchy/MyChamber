import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  DEMO_ALSHIFA_CHAMBER_ID,
  DEMO_CAREPLUS_CHAMBER_ID,
  DEMO_CUMILLA_CHAMBER_ID,
  DEMO_DOCTOR_ID,
} from '../seed/demo-seed';
import type {
  Actor,
  AuthAdapter,
  DataStore,
  DemoAccountDescriptor,
  SessionRequestLike,
} from './types';

export const DEMO_SESSION_COOKIE_NAME = 'mychamber_session';

export const DEMO_ACCOUNTS: Record<string, DemoAccountDescriptor> = {
  doctor: {
    accountId: 'doctor',
    authUserId: 'doctor',
    doctorId: DEMO_DOCTOR_ID,
    role: 'doctor',
    name: 'Dr. Rafiqul Hasan (DEMO)',
    chamberIds: [
      DEMO_ALSHIFA_CHAMBER_ID,
      DEMO_CAREPLUS_CHAMBER_ID,
      DEMO_CUMILLA_CHAMBER_ID,
    ],
    labelEn: 'Doctor (All Chambers)',
    labelBn: 'চিকিৎসক (সকল চেম্বার)',
  },
  'assistant-alshifa': {
    accountId: 'assistant-alshifa',
    authUserId: 'assistant-alshifa',
    doctorId: DEMO_DOCTOR_ID,
    role: 'assistant',
    name: 'Karim Uddin (Al-Shifa Desk)',
    chamberIds: [DEMO_ALSHIFA_CHAMBER_ID],
    labelEn: 'Assistant — Al-Shifa Chamber',
    labelBn: 'সহকারী — আল-শিফা চেম্বার',
  },
  'assistant-careplus': {
    accountId: 'assistant-careplus',
    authUserId: 'assistant-careplus',
    doctorId: DEMO_DOCTOR_ID,
    role: 'assistant',
    name: 'Nusrat Jahan (CarePlus Desk)',
    chamberIds: [DEMO_CAREPLUS_CHAMBER_ID],
    labelEn: 'Assistant — CarePlus Diagnostic',
    labelBn: 'সহকারী — কেয়ারপ্লাস ডায়াগনস্টিক',
  },
};

function parseCookieHeader(
  headerValue: string | null,
  cookieName: string,
): string | null {
  if (!headerValue) {
    return null;
  }
  const parts = headerValue.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const name = trimmed.slice(0, eqIndex).trim();
    if (name === cookieName) {
      return decodeURIComponent(trimmed.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

/**
 * Signed cookie authentication adapter for the local Demo Doctor & chamber-scoped assistants.
 */
export class DemoAuthAdapter implements AuthAdapter {
  public readonly cookieName = DEMO_SESSION_COOKIE_NAME;
  private readonly secret: string;

  constructor(
    private readonly store: DataStore,
    secret: string = process.env.MYCHAMBER_AUTH_SECRET ??
      'mychamber-demo-local-secret',
  ) {
    this.secret = secret;
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.secret).update(payload).digest('hex');
  }

  createSessionCookie(accountId: string): string {
    const account = DEMO_ACCOUNTS[accountId];
    if (!account) {
      throw new Error(`Unknown demo account: ${accountId}`);
    }
    const payload = Buffer.from(
      JSON.stringify({ accountId: account.accountId, doctorId: account.doctorId }),
      'utf8',
    ).toString('base64url');
    const signature = this.sign(payload);
    return `${payload}.${signature}`;
  }

  async getActorFromCookie(
    cookieValue?: string | null,
  ): Promise<Actor | null> {
    if (!cookieValue) {
      return null;
    }
    const dotIdx = cookieValue.indexOf('.');
    if (dotIdx <= 0) {
      return null;
    }
    const payload = cookieValue.slice(0, dotIdx);
    const providedSig = cookieValue.slice(dotIdx + 1);
    const expectedSig = this.sign(payload);

    const providedBuf = Buffer.from(providedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      providedBuf.length !== expectedBuf.length ||
      !timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return null;
    }

    let parsed: { accountId?: string; doctorId?: string };
    try {
      const json = Buffer.from(payload, 'base64url').toString('utf8');
      parsed = JSON.parse(json) as { accountId?: string; doctorId?: string };
    } catch {
      return null;
    }

    if (!parsed.accountId || !parsed.doctorId) {
      return null;
    }

    const demoAccount = DEMO_ACCOUNTS[parsed.accountId];
    if (!demoAccount) {
      return null;
    }

    const state = await this.store.read();
    const membership = state.memberships.find(
      (m) =>
        m.doctorId === parsed.doctorId &&
        m.authUserId === demoAccount.authUserId &&
        m.active,
    );

    if (!membership) {
      return null;
    }

    return {
      accountId: demoAccount.accountId,
      authUserId: membership.authUserId,
      doctorId: membership.doctorId,
      role: membership.role,
      name: membership.name,
      chamberIds: [...membership.chamberIds],
    };
  }

  async getSession(req: SessionRequestLike): Promise<Actor | null> {
    const fromNextCookies = req.cookies?.get(this.cookieName)?.value ?? null;
    if (fromNextCookies) {
      return this.getActorFromCookie(fromNextCookies);
    }
    const cookieHeader = req.headers?.get('cookie') ?? null;
    const rawCookie = parseCookieHeader(cookieHeader, this.cookieName);
    return this.getActorFromCookie(rawCookie);
  }
}

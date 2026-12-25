import { randomUUID } from 'node:crypto';
import { NotificationSchema, type Notification } from '@mychamber/shared';
import type {
  DataStore,
  DatabaseState,
  EmailAdapter,
  SendEmailInput,
} from './types';

const RESEND_API_URL = 'https://api.resend.com/emails';
const EMAIL_REQUEST_TIMEOUT_MS = 8_000;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function resolveSafeActionUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/')) {
    const base = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
    return base ? `${base}${trimmed}` : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export interface EmailTemplateOptions {
  subject: string;
  message: string;
  doctorName?: string;
  actionUrl?: string;
  actionLabel?: string;
  isDemo?: boolean;
}

/**
 * Renders a calm, accessible HTML email matching MyChamber's 60-30-10 Calm & Coral
 * palette. Never embeds medical report attachments or clinical complaints.
 */
export function buildMyChamberEmailHtml(options: EmailTemplateOptions): string {
  const safeSubject = escapeHtml(options.subject);
  const safeMessage = escapeHtml(options.message).replaceAll('\n', '<br />');
  const safeDoctor = escapeHtml(options.doctorName ?? 'MyChamber Clinic');
  const safeUrl = resolveSafeActionUrl(options.actionUrl);
  const safeActionLabel = escapeHtml(options.actionLabel ?? 'View Details');

  const demoBanner = options.isDemo
    ? `<p style="margin:0 0 12px 0;display:inline-block;background:#F2B441;color:#0B3B40;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;letter-spacing:0.04em;">DEMO MODE</p>`
    : '';

  const actionButton = safeUrl
    ? `<div style="margin-top:24px;">
        <a href="${escapeHtml(safeUrl)}" style="display:inline-block;background:#0F6E6E;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:10px;">
          ${safeActionLabel}
        </a>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${safeSubject}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background:#FFFCF8;color:#0B3B40;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;line-height:1.6;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #D5E5E2;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="background:#0F6E6E;padding:20px 24px;color:#FFFFFF;">
          ${demoBanner}
          <div style="font-size:18px;font-weight:700;letter-spacing:-0.01em;">MyChamber</div>
          <div style="font-size:13px;opacity:0.9;margin-top:2px;">${safeDoctor}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px 24px;">
          <h1 style="margin:0 0 14px 0;font-size:19px;line-height:1.35;color:#0B3B40;">${safeSubject}</h1>
          <div style="background:#E6F4F1;border:1px solid #D5E5E2;border-radius:12px;padding:16px 18px;font-size:14px;color:#0B3B40;">
            ${safeMessage}
          </div>
          ${actionButton}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 24px;background:#FFFCF8;border-top:1px solid #D5E5E2;font-size:12px;color:#4A6366;">
          For your privacy (PDPA 2026), medical reports and clinical notes are never attached to emails. Sign in to the secure portal to view clinical files.
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildEmailNotification(
  input: SendEmailInput,
  status: 'queued' | 'sent' | 'failed',
  attempts: number,
  nowIso: string,
): Notification {
  return NotificationSchema.parse({
    id: `ntf-${randomUUID()}`,
    doctorId: input.doctorId,
    appointmentId: input.appointmentId,
    channel: 'email',
    recipientPhone: '',
    recipientEmail: input.recipientEmail.trim().toLowerCase(),
    subject: input.subject.trim(),
    template: input.template,
    message: input.message,
    sendAt: input.sendAt ?? nowIso,
    status,
    attempts,
    createdAt: nowIso,
  });
}

/**
 * Local-first simulated email adapter storing rendered notifications in DatabaseState
 * so the Settings outbox preview works out of the box without external API credentials.
 */
export class MockEmailAdapter implements EmailAdapter {
  readonly mode = 'mock' as const;

  constructor(private readonly store: DataStore) {}

  queueEmailInState(state: DatabaseState, input: SendEmailInput): Notification {
    const now = new Date();
    const nowIso = now.toISOString();
    const sendAt = input.sendAt ?? nowIso;
    const isImmediate = new Date(sendAt).getTime() <= now.getTime();
    const notification = buildEmailNotification(
      input,
      isImmediate ? 'sent' : 'queued',
      isImmediate ? 1 : 0,
      nowIso,
    );
    state.notifications.push(notification);
    return notification;
  }

  async sendEmail(input: SendEmailInput): Promise<Notification> {
    return this.store.withTransaction((state) =>
      this.queueEmailInState(state, input),
    );
  }

  async getEmailOutbox(doctorId: string, limit = 50): Promise<Notification[]> {
    const state = await this.store.read();
    return state.notifications
      .filter((n) => n.doctorId === doctorId && n.channel === 'email')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
}

export interface ResendEmailAdapterConfig {
  apiKey: string;
  from: string;
  fetchImpl?: typeof fetch;
}

/**
 * Zero-dependency production email adapter backed by Resend's REST API via native fetch.
 * Always persists an audit record in DatabaseState with the final sent/failed outcome.
 */
export class ResendEmailAdapter implements EmailAdapter {
  readonly mode = 'resend' as const;
  private readonly apiKey: string;
  private readonly from: string;
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly store: DataStore,
    config: ResendEmailAdapterConfig,
  ) {
    this.apiKey = config.apiKey;
    this.from = config.from;
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  queueEmailInState(state: DatabaseState, input: SendEmailInput): Notification {
    const nowIso = new Date().toISOString();
    const notification = buildEmailNotification(input, 'queued', 0, nowIso);
    state.notifications.push(notification);
    return notification;
  }

  async sendEmail(input: SendEmailInput): Promise<Notification> {
    const nowIso = new Date().toISOString();
    const html =
      input.html ??
      buildMyChamberEmailHtml({
        subject: input.subject,
        message: input.message,
        doctorName: input.doctorName,
        actionUrl: input.actionUrl,
        actionLabel: input.actionLabel,
        isDemo: input.isDemo,
      });

    let delivered = false;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        EMAIL_REQUEST_TIMEOUT_MS,
      );
      try {
        const res = await this.fetchImpl(RESEND_API_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: this.from,
            to: [input.recipientEmail.trim().toLowerCase()],
            subject: input.subject.trim(),
            html,
            text: input.message,
          }),
          signal: controller.signal,
        });
        delivered = res.ok;
        if (!res.ok) {
          console.error(
            `[email-adapter] Resend delivery failed with status ${res.status}`,
          );
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      console.error('[email-adapter] Resend request error:', err);
      delivered = false;
    }

    return this.store.withTransaction((state) => {
      const notification = buildEmailNotification(
        input,
        delivered ? 'sent' : 'failed',
        1,
        nowIso,
      );
      state.notifications.push(notification);
      return notification;
    });
  }

  async getEmailOutbox(doctorId: string, limit = 50): Promise<Notification[]> {
    const state = await this.store.read();
    return state.notifications
      .filter((n) => n.doctorId === doctorId && n.channel === 'email')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
}

/**
 * Selects ResendEmailAdapter when both RESEND_API_KEY and EMAIL_FROM are configured;
 * falls back cleanly to MockEmailAdapter for local-first development and demos.
 */
export function createEmailAdapter(store: DataStore): EmailAdapter {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (apiKey && from) {
    return new ResendEmailAdapter(store, { apiKey, from });
  }
  return new MockEmailAdapter(store);
}

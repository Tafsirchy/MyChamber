import { randomInt, randomUUID } from 'node:crypto';
import { NotificationSchema, type Notification } from '@mychamber/shared';
import type {
  DataStore,
  DatabaseState,
  OtpChallenge,
  OtpSendResult,
  QueueSmsInput,
  SmsAdapter,
} from './types';

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

/**
 * Local-first simulated SMS adapter persisting OTP challenges and SMS outbox entries
 * in DatabaseState so demo UI drawers can inspect simulated messages without a carrier.
 */
export class MockSmsAdapter implements SmsAdapter {
  constructor(private readonly store: DataStore) {}

  async sendOtp(doctorId: string, phone: string): Promise<OtpSendResult> {
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS).toISOString();
    const code = String(randomInt(1000, 10000));
    const challengeId = `otp-${randomUUID()}`;

    return this.store.withTransaction((state) => {
      const nowMs = now.getTime();
      // Prune expired challenges and supersede earlier challenges for the same tenant + phone
      state.otpChallenges = state.otpChallenges.filter(
        (c) =>
          new Date(c.expiresAt).getTime() > nowMs &&
          !(c.doctorId === doctorId && c.phone === phone),
      );

      const challenge: OtpChallenge = {
        id: challengeId,
        doctorId,
        phone,
        code,
        expiresAt,
        verified: false,
        attempts: 0,
        createdAt: nowIso,
      };
      state.otpChallenges.push(challenge);

      const notification = this.queueSmsInState(state, {
        doctorId,
        recipientPhone: phone,
        template: 'otp_verification',
        message: `MyChamber verification code: ${code}. Valid for 5 minutes.`,
        sendAt: nowIso,
      });

      return {
        challengeId,
        phone,
        code,
        expiresAt,
        notification,
      };
    });
  }

  verifyOtpInState(
    state: DatabaseState,
    doctorId: string,
    phone: string,
    code: string,
  ): boolean {
    const nowMs = Date.now();
    const candidates = state.otpChallenges
      .filter(
        (c) =>
          c.doctorId === doctorId &&
          c.phone === phone &&
          !c.verified &&
          new Date(c.expiresAt).getTime() >= nowMs &&
          c.attempts < MAX_OTP_ATTEMPTS,
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const latest = candidates[0];
    if (!latest) {
      return false;
    }

    if (latest.code !== code) {
      latest.attempts += 1;
      return false;
    }

    latest.verified = true;
    return true;
  }

  async verifyOtp(
    doctorId: string,
    phone: string,
    code: string,
  ): Promise<boolean> {
    return this.store.withTransaction((state) =>
      this.verifyOtpInState(state, doctorId, phone, code),
    );
  }

  queueSmsInState(state: DatabaseState, input: QueueSmsInput): Notification {
    const now = new Date();
    const nowIso = now.toISOString();
    const sendAt = input.sendAt ?? nowIso;
    const isImmediate = new Date(sendAt).getTime() <= now.getTime();

    const notification = NotificationSchema.parse({
      id: `ntf-${randomUUID()}`,
      doctorId: input.doctorId,
      appointmentId: input.appointmentId,
      channel: 'sms',
      recipientPhone: input.recipientPhone,
      template: input.template,
      message: input.message,
      sendAt,
      status: isImmediate ? 'sent' : 'queued',
      attempts: isImmediate ? 1 : 0,
      createdAt: nowIso,
    });

    state.notifications.push(notification);
    return notification;
  }

  async queueSms(input: QueueSmsInput): Promise<Notification> {
    return this.store.withTransaction((state) =>
      this.queueSmsInState(state, input),
    );
  }

  async getOutbox(doctorId: string, limit = 50): Promise<Notification[]> {
    const state = await this.store.read();
    return state.notifications
      .filter((n) => n.doctorId === doctorId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
}

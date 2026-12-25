import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildMyChamberEmailHtml,
  MockEmailAdapter,
  ResendEmailAdapter,
} from './email-adapter';
import { LocalFileStore } from './local-file-store';
import { LocalJsonStore } from './local-json-store';
import { SseRealtimeBus } from './realtime-bus';
import { MockSmsAdapter } from './sms-adapter';
import { DEMO_ALSHIFA_CHAMBER_ID, DEMO_DOCTOR_ID } from '../seed/demo-seed';
import { BookingService } from '../services/booking-service';
import { ContentService } from '../services/content-service';
import { QueueService } from '../services/queue-service';
import { ReminderService } from '../services/reminder-service';
import { ReportService } from '../services/report-service';
import { ScheduleService } from '../services/schedule-service';
import type { Actor } from './types';

const DOCTOR_ACTOR: Actor = {
  accountId: 'acc-doctor-demo',
  authUserId: 'usr-doctor-demo',
  doctorId: DEMO_DOCTOR_ID,
  role: 'doctor',
  name: 'Dr. Rafiqul Hasan (DEMO)',
  chamberIds: [DEMO_ALSHIFA_CHAMBER_ID, 'ch-careplus'],
};

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

describe('Email Service Integration', () => {
  let tmpDir: string;
  let store: LocalJsonStore;
  let fileStore: LocalFileStore;
  let smsAdapter: MockSmsAdapter;
  let emailAdapter: MockEmailAdapter;
  let bus: SseRealtimeBus;

  beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'mychamber-email-test-'));
    store = new LocalJsonStore(path.join(tmpDir, 'db.json'));
    fileStore = new LocalFileStore(path.join(tmpDir, 'uploads'));
    smsAdapter = new MockSmsAdapter(store);
    emailAdapter = new MockEmailAdapter(store);
    bus = new SseRealtimeBus();
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('escapes HTML and renders Calm & Coral template with PDPA privacy notice', () => {
    const html = buildMyChamberEmailHtml({
      subject: 'Serial <script>alert(1)</script>',
      message: 'Hello <b>Patient</b>\nLine 2',
      doctorName: 'Dr. Rafiqul Hasan (DEMO)',
      actionUrl: '/booking/TRK-123',
      actionLabel: 'Track Live Serial',
      isDemo: true,
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('#0F6E6E');
    expect(html).toContain('#FFFCF8');
    expect(html).toContain('DEMO MODE');
    expect(html).toContain('PDPA 2026');
    expect(html).toContain('href="/booking/TRK-123"');
  });

  it('MockEmailAdapter stores email records separately from SMS notifications', async () => {
    await smsAdapter.queueSms({
      doctorId: DEMO_DOCTOR_ID,
      recipientPhone: '01711111111',
      template: 'same_day_reminder',
      message: 'SMS reminder',
    });
    const sent = await emailAdapter.sendEmail({
      doctorId: DEMO_DOCTOR_ID,
      recipientEmail: 'Patient@Example.COM',
      subject: 'Booking Confirmed',
      template: 'booking_confirmed',
      message: 'Your serial is confirmed.',
    });

    expect(sent.channel).toBe('email');
    expect(sent.status).toBe('sent');
    expect(sent.recipientEmail).toBe('patient@example.com');

    const emailOutbox = await emailAdapter.getEmailOutbox(DEMO_DOCTOR_ID);
    expect(emailOutbox).toHaveLength(1);
    expect(emailOutbox[0]?.subject).toBe('Booking Confirmed');

    const reminderService = new ReminderService(store, smsAdapter);
    const smsOutbox = await reminderService.getOutbox(DOCTOR_ACTOR);
    expect(smsOutbox.notifications.every((n) => n.channel !== 'email')).toBe(
      true,
    );
  });

  it('ResendEmailAdapter handles both success and delivery failure gracefully', async () => {
    const okFetch = vi.fn(async () => new Response('{"id":"re_1"}', { status: 200 }));
    const okAdapter = new ResendEmailAdapter(store, {
      apiKey: 're_test_key',
      from: 'MyChamber <noreply@example.com>',
      fetchImpl: okFetch as typeof fetch,
    });

    const okResult = await okAdapter.sendEmail({
      doctorId: DEMO_DOCTOR_ID,
      recipientEmail: 'doc@example.com',
      subject: 'Test OK',
      template: 'test_email',
      message: 'Hello from Resend',
    });
    expect(okResult.status).toBe('sent');
    expect(okFetch).toHaveBeenCalledTimes(1);

    const failFetch = vi.fn(async () => new Response('Unauthorized', { status: 401 }));
    const failAdapter = new ResendEmailAdapter(store, {
      apiKey: 're_bad_key',
      from: 'MyChamber <noreply@example.com>',
      fetchImpl: failFetch as typeof fetch,
    });

    const failResult = await failAdapter.sendEmail({
      doctorId: DEMO_DOCTOR_ID,
      recipientEmail: 'doc@example.com',
      subject: 'Test Fail',
      template: 'test_email',
      message: 'Should fail safely',
    });
    expect(failResult.status).toBe('failed');
    expect(failResult.attempts).toBe(1);
  });

  it('triggers emails for booking, cancellation, lab report alert, delay, session close, and holiday', async () => {
    const bookingService = new BookingService(
      store,
      smsAdapter,
      bus,
      emailAdapter,
    );
    const queueService = new QueueService(store, smsAdapter, bus, emailAdapter);
    const reportService = new ReportService(
      store,
      fileStore,
      bus,
      'test-secret',
      emailAdapter,
    );
    const scheduleService = new ScheduleService(
      store,
      smsAdapter,
      bus,
      emailAdapter,
    );
    const contentService = new ContentService(store);

    // Update doctor notification email via Settings
    const updated = await contentService.updateSettings(DOCTOR_ACTOR, {
      email: 'dr.alerts@example.com',
    });
    expect(updated.doctor.email).toBe('dr.alerts@example.com');

    // Ensure upcoming sessions exist
    const sessions = await scheduleService.ensureUpcomingSessions(DEMO_DOCTOR_ID, 14);
    const alShifaSession = sessions.find(
      (s) => s.chamberId === DEMO_ALSHIFA_CHAMBER_ID && s.status === 'open',
    );
    expect(alShifaSession).toBeTruthy();

    // 1. Online booking with optional email
    const otp = await bookingService.requestOtp('01755554444', DEMO_DOCTOR_ID);
    const booked = await bookingService.createOnlineBooking(
      {
        sessionId: alShifaSession!.id,
        patientName: 'Tariq Mahmud',
        age: 34,
        phone: '01755554444',
        email: 'tariq@example.com',
        visitType: 'new',
        chiefComplaint: 'Sensitive chest tightness note',
        otpCode: otp.code,
        privacyConsent: true,
      },
      DEMO_DOCTOR_ID,
    );
    expect(booked.appointment.patientSnapshot.email).toBe('tariq@example.com');

    // 2. Lab report upload triggers PDPA-safe alert to doctor (NO complaint text)
    const uploadGrant = await reportService.createSignedUpload({
      doctorId: DEMO_DOCTOR_ID,
      bookingToken: booked.appointment.trackingToken,
      fileName: 'ecg-report.png',
      mimeType: 'image/png',
      size: VALID_PNG.byteLength,
    });
    await reportService.uploadPatientReport({
      uploadToken: uploadGrant.uploadToken,
      buffer: VALID_PNG,
    });

    // 3. Session delay sends patient + doctor summary emails
    await queueService.delaySession(alShifaSession!.id, 20, DOCTOR_ACTOR);

    // 4. Booking cancellation sends cancellation email to patient
    await bookingService.cancelByToken(
      booked.appointment.trackingToken,
      DEMO_DOCTOR_ID,
    );

    // 5. End session sends daily closing summary to doctor
    const currentState = await store.read();
    const unsettledSettlements = currentState.appointments
      .filter(
        (a) =>
          a.doctorId === DEMO_DOCTOR_ID &&
          a.sessionId === alShifaSession!.id &&
          (a.status === 'booked' ||
            a.status === 'arrived' ||
            a.status === 'in_consultation' ||
            a.status === 'skipped'),
      )
      .map((a) => ({
        appointmentId: a.id,
        action: 'done' as const,
      }));
    const endTarget = await queueService.endSession(
      alShifaSession!.id,
      { countedCash: 0, settlements: unsettledSettlements },
      DOCTOR_ACTOR,
    );
    expect(endTarget.session.status).toBe('ended');

    // 6. Schedule holiday triggers leave summary email to doctor & notice to affected patients
    const nextSession = sessions.find(
      (s) =>
        s.id !== alShifaSession!.id &&
        s.chamberId === DEMO_ALSHIFA_CHAMBER_ID &&
        s.status === 'open',
    );
    expect(nextSession).toBeTruthy();
    const otp2 = await bookingService.requestOtp('01766665555', DEMO_DOCTOR_ID);
    await bookingService.createOnlineBooking(
      {
        sessionId: nextSession!.id,
        patientName: 'Farhana Akter',
        age: 29,
        phone: '01766665555',
        email: 'farhana@example.com',
        visitType: 'new',
        otpCode: otp2.code,
        privacyConsent: true,
      },
      DEMO_DOCTOR_ID,
    );
    await scheduleService.addHoliday(DOCTOR_ACTOR, {
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      from: nextSession!.date,
      to: nextSession!.date,
      message: { en: 'Medical conference', bn: 'চিকিৎসা সম্মেলন' },
      action: 'cancel_and_notify',
    });

    const outbox = await emailAdapter.getEmailOutbox(DEMO_DOCTOR_ID, 50);
    const templates = new Set(outbox.map((n) => n.template));

    expect(templates.has('booking_confirmed')).toBe(true);
    expect(templates.has('lab_report_uploaded')).toBe(true);
    expect(templates.has('session_delayed')).toBe(true);
    expect(templates.has('session_delayed_summary')).toBe(true);
    expect(templates.has('booking_cancelled')).toBe(true);
    expect(templates.has('session_closing_summary')).toBe(true);
    expect(templates.has('holiday_cancelled')).toBe(true);
    expect(templates.has('holiday_summary')).toBe(true);

    // PDPA check: lab report email NEVER leaks chief complaint
    const reportEmail = outbox.find((n) => n.template === 'lab_report_uploaded');
    expect(reportEmail?.recipientEmail).toBe('dr.alerts@example.com');
    expect(reportEmail?.message).not.toContain('Sensitive chest tightness note');
  });
});

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEMO_DOCTOR_ID } from '../seed/demo-seed';
import {
  BookingService,
  DomainError,
  createServerContext,
} from './booking-service';
import type { Actor, RealtimeEvent } from '../adapters/types';

const tempDirs: string[] = [];

async function createIsolatedTestContext() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mychamber-test-'));
  tempDirs.push(dir);
  const dbPath = path.join(dir, 'db.json');
  return createServerContext(dbPath);
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );
});

describe('BookingService & Server Adapters', () => {
  it('auto-seeds Demo Doctor, 3 chambers, staff memberships, bilingual content, family patients, and realistic active session', async () => {
    const { store, authAdapter } = await createIsolatedTestContext();
    const state = await store.read();

    const doctor = state.doctors.find((d) => d.id === DEMO_DOCTOR_ID);
    expect(doctor).toBeDefined();
    expect(doctor?.bmdcNo).toBe('A-00000-DEMO');
    expect(doctor?.isDemo).toBe(true);
    expect(doctor?.theme.showTestimonials).toBe(false);

    expect(state.chambers).toHaveLength(3);
    expect(state.chambers.map((c) => c.bookingMode).sort()).toEqual([
      'full',
      'info_only',
      'quota',
    ]);

    expect(state.memberships).toHaveLength(3);
    expect(state.contents.filter((c) => c.type === 'service')).toHaveLength(6);
    expect(state.contents.filter((c) => c.type === 'faq')).toHaveLength(5);

    const familyPatients = state.patients.filter(
      (p) => p.doctorId === DEMO_DOCTOR_ID && p.phone === '01711000001',
    );
    expect(familyPatients).toHaveLength(2);
    expect(familyPatients.map((p) => p.patientNo).sort()).toEqual([
      'PAT-0001',
      'PAT-0002',
    ]);

    const alshifaOpenSession = state.sessions.find(
      (s) => s.chamberId === 'ch-alshifa' && s.status === 'open',
    );
    expect(alshifaOpenSession).toBeDefined();

    const sessionAppointments = state.appointments.filter(
      (a) => a.sessionId === alshifaOpenSession?.id,
    );
    const statuses = new Set(sessionAppointments.map((a) => a.status));
    expect(statuses.has('done')).toBe(true);
    expect(statuses.has('in_consultation')).toBe(true);
    expect(statuses.has('arrived')).toBe(true);
    expect(statuses.has('booked')).toBe(true);
    expect(statuses.has('skipped')).toBe(true);

    const cookie = authAdapter.createSessionCookie('assistant-alshifa');
    const actor = await authAdapter.getActorFromCookie(cookie);
    expect(actor).not.toBeNull();
    expect(actor?.role).toBe('assistant');
    expect(actor?.chamberIds).toEqual(['ch-alshifa']);
    expect(await authAdapter.getActorFromCookie('tampered.cookie')).toBeNull();
  });

  it('prevents overbooking and assigns unique sequential serials under 10 concurrent booking requests', async () => {
    const { store, bookingService } = await createIsolatedTestContext();

    const testSessionId = 'sess-concurrency-test';
    await store.withTransaction((state) => {
      state.sessions.push({
        id: testSessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: 'ch-alshifa',
        date: '2026-12-30',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 3,
        walkInCapacity: 2,
        capacity: 5,
        onlineBooked: 0,
        walkInBooked: 0,
        booked: 0,
        lastSerial: 0,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      });
    });

    const phones = Array.from(
      { length: 10 },
      (_, idx) => `017120000${String(idx).padStart(2, '0')}`,
    );
    const otps = await Promise.all(
      phones.map((phone) => bookingService.requestOtp(phone)),
    );

    const results = await Promise.allSettled(
      phones.map((phone, idx) =>
        bookingService.createOnlineBooking({
          sessionId: testSessionId,
          patientName: `Patient ${idx + 1}`,
          age: 30 + idx,
          gender: 'male',
          phone,
          visitType: 'new',
          otpCode: otps[idx]!.code,
          idempotencyKey: `concurrent-key-${idx}`,
          privacyConsent: true,
        }),
      ),
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(3);
    expect(rejected).toHaveLength(7);

    const serials = fulfilled
      .map((r) => r.value.appointment.serial)
      .sort((a, b) => a - b);
    expect(serials).toEqual([1, 2, 3]);

    for (const failure of rejected) {
      expect(failure.reason).toBeInstanceOf(DomainError);
      const err = failure.reason as DomainError;
      expect(['ONLINE_QUOTA_FULL', 'SESSION_FULL']).toContain(err.code);
    }

    const updatedState = await store.read();
    const session = updatedState.sessions.find((s) => s.id === testSessionId);
    expect(session?.booked).toBe(3);
    expect(session?.onlineBooked).toBe(3);
    expect(session?.lastSerial).toBe(3);
    expect(
      updatedState.appointments.filter((a) => a.sessionId === testSessionId),
    ).toHaveLength(3);
  });

  it('returns the existing appointment for duplicate idempotencyKey without consuming another slot', async () => {
    const { store, bookingService } = await createIsolatedTestContext();

    const testSessionId = 'sess-idempotency-test';
    await store.withTransaction((state) => {
      state.sessions.push({
        id: testSessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: 'ch-alshifa',
        date: '2026-12-31',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 1,
        walkInCapacity: 1,
        capacity: 2,
        onlineBooked: 0,
        walkInBooked: 0,
        booked: 0,
        lastSerial: 0,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      });
    });

    const otp = await bookingService.requestOtp('01713000001');
    const payload = {
      sessionId: testSessionId,
      patientName: 'Farhana Yasmin',
      age: 34,
      gender: 'female' as const,
      phone: '01713000001',
      visitType: 'new' as const,
      otpCode: otp.code,
      idempotencyKey: 'idem-same-request-01',
      privacyConsent: true as const,
    };

    const first = await bookingService.createOnlineBooking(payload);
    const second = await bookingService.createOnlineBooking(payload);

    expect(second.appointment.id).toBe(first.appointment.id);
    expect(second.appointment.serial).toBe(first.appointment.serial);
    expect(second.appointment.trackingToken).toBe(
      first.appointment.trackingToken,
    );

    const state = await store.read();
    const session = state.sessions.find((s) => s.id === testSessionId);
    expect(session?.booked).toBe(1);
    expect(session?.onlineBooked).toBe(1);
    expect(session?.lastSerial).toBe(1);
  });

  it('enforces booking mode boundaries, guardian consent, and chamber-scoped assistant permissions', async () => {
    const { store, authAdapter, bookingService } =
      await createIsolatedTestContext();

    await store.withTransaction((state) => {
      state.sessions.push(
        {
          id: 'sess-info-only',
          doctorId: DEMO_DOCTOR_ID,
          chamberId: 'ch-cumilla',
          date: '2026-12-28',
          startTime: '10:00',
          endTime: '14:00',
          onlineCapacity: 0,
          walkInCapacity: 0,
          capacity: 0,
          onlineBooked: 0,
          walkInBooked: 0,
          booked: 0,
          lastSerial: 0,
          currentSerial: 0,
          delayMinutes: 0,
          status: 'open',
        },
        {
          id: 'sess-quota',
          doctorId: DEMO_DOCTOR_ID,
          chamberId: 'ch-careplus',
          date: '2026-12-29',
          startTime: '16:00',
          endTime: '19:00',
          onlineCapacity: 10,
          walkInCapacity: 0,
          capacity: 10,
          onlineBooked: 0,
          walkInBooked: 0,
          booked: 0,
          lastSerial: 0,
          currentSerial: 0,
          delayMinutes: 0,
          status: 'open',
        },
        {
          id: 'sess-alshifa-guard',
          doctorId: DEMO_DOCTOR_ID,
          chamberId: 'ch-alshifa',
          date: '2026-12-29',
          startTime: '17:00',
          endTime: '21:00',
          onlineCapacity: 5,
          walkInCapacity: 5,
          capacity: 10,
          onlineBooked: 0,
          walkInBooked: 0,
          booked: 0,
          lastSerial: 0,
          currentSerial: 0,
          delayMinutes: 0,
          status: 'open',
        },
      );
    });

    const otp = await bookingService.requestOtp('01714000001');

    // 1. info_only rejects online booking
    await expect(
      bookingService.createOnlineBooking({
        sessionId: 'sess-info-only',
        patientName: 'Test Patient',
        age: 29,
        phone: '01714000001',
        visitType: 'new',
        otpCode: otp.code,
        privacyConsent: true,
      }),
    ).rejects.toMatchObject({
      code: 'BOOKING_NOT_ALLOWED_INFO_ONLY',
    });

    // 2. age < 18 without guardianConsent fails validation
    await expect(
      bookingService.createOnlineBooking({
        sessionId: 'sess-alshifa-guard',
        patientName: 'Minor Patient',
        age: 14,
        phone: '01714000001',
        visitType: 'new',
        otpCode: otp.code,
        privacyConsent: true,
      }),
    ).rejects.toBeInstanceOf(DomainError);

    // 3. quota chamber rejects walk-in panel booking
    const careplusActor = (await authAdapter.getActorFromCookie(
      authAdapter.createSessionCookie('assistant-careplus'),
    )) as Actor;

    await expect(
      bookingService.createPanelBooking(
        {
          sessionId: 'sess-quota',
          patientName: 'Walkin Attempt',
          age: 40,
          phone: '01714000002',
          visitType: 'new',
          source: 'walk_in',
        },
        careplusActor,
      ),
    ).rejects.toMatchObject({
      code: 'WALKIN_NOT_ALLOWED_ON_QUOTA',
    });

    // 4. assistant-careplus cannot create panel booking for ch-alshifa
    await expect(
      bookingService.createPanelBooking(
        {
          sessionId: 'sess-alshifa-guard',
          patientName: 'Cross Chamber Attempt',
          age: 40,
          phone: '01714000003',
          visitType: 'new',
          source: 'walk_in',
        },
        careplusActor,
      ),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN_CHAMBER',
      status: 403,
    });
  });

  it('shares sequential serials across online + walk-in bookings and frees capacity on cancelByToken with SMS + realtime event', async () => {
    const { store, authAdapter, smsAdapter, realtimeBus, bookingService } =
      await createIsolatedTestContext();

    const sessionId = 'sess-unified-cancel';
    await store.withTransaction((state) => {
      state.sessions.push({
        id: sessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: 'ch-alshifa',
        date: '2026-12-27',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 3,
        walkInCapacity: 2,
        capacity: 5,
        onlineBooked: 0,
        walkInBooked: 0,
        booked: 0,
        lastSerial: 0,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      });
    });

    const events: RealtimeEvent[] = [];
    const unsubscribe = realtimeBus.subscribe(DEMO_DOCTOR_ID, (ev) => {
      events.push(ev);
    });

    const otp = await bookingService.requestOtp('01715000001');
    const onlineBooking = await bookingService.createOnlineBooking({
      sessionId,
      patientName: 'Online Patient',
      age: 35,
      phone: '01715000001',
      visitType: 'new',
      otpCode: otp.code,
      privacyConsent: true,
    });
    expect(onlineBooking.appointment.serial).toBe(1);

    const alshifaActor = (await authAdapter.getActorFromCookie(
      authAdapter.createSessionCookie('assistant-alshifa'),
    )) as Actor;

    const walkInBooking = await bookingService.createPanelBooking(
      {
        sessionId,
        patientName: 'Walkin Patient',
        age: 42,
        phone: '01715000002',
        visitType: 'new',
        source: 'walk_in',
      },
      alshifaActor,
    );
    expect(walkInBooking.appointment.serial).toBe(2);

    const cancelResult = await bookingService.cancelByToken(
      onlineBooking.appointment.trackingToken,
    );
    expect(cancelResult.appointment.status).toBe('cancelled');
    expect(cancelResult.session.booked).toBe(1);
    expect(cancelResult.session.onlineBooked).toBe(0);
    expect(cancelResult.session.walkInBooked).toBe(1);
    expect(cancelResult.session.lastSerial).toBe(2);

    const outbox = await smsAdapter.getOutbox(DEMO_DOCTOR_ID);
    expect(
      outbox.some(
        (msg) =>
          msg.appointmentId === onlineBooking.appointment.id &&
          msg.template === 'booking_cancelled',
      ),
    ).toBe(true);

    expect(events.some((e) => e.type === 'booking.cancelled')).toBe(true);

    // Cancelling an already-cancelled appointment fails state machine guard
    await expect(
      bookingService.cancelByToken(onlineBooking.appointment.trackingToken),
    ).rejects.toBeInstanceOf(DomainError);

    unsubscribe();
    expect(BookingService).toBeDefined();
  });

  it('persists failed OTP attempts across createOnlineBooking calls and locks out the real OTP after 5 wrong attempts', async () => {
    const { store, bookingService } = await createIsolatedTestContext();

    const sessionId = 'sess-otp-lockout';
    await store.withTransaction((state) => {
      state.sessions.push({
        id: sessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: 'ch-alshifa',
        date: '2026-12-26',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 5,
        walkInCapacity: 2,
        capacity: 7,
        onlineBooked: 0,
        walkInBooked: 0,
        booked: 0,
        lastSerial: 0,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      });
    });

    const phone = '01716000001';
    const otp = await bookingService.requestOtp(phone);
    const wrongOtp = otp.code === '0000' ? '9999' : '0000';

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(
        bookingService.createOnlineBooking({
          sessionId,
          patientName: 'Brute Force Tester',
          age: 28,
          phone,
          visitType: 'new',
          otpCode: wrongOtp,
          privacyConsent: true,
        }),
      ).rejects.toMatchObject({
        code: 'INVALID_OTP',
        status: 401,
      });
    }

    // 6th attempt using the real OTP must still be rejected because MAX_OTP_ATTEMPTS (5) was reached
    await expect(
      bookingService.createOnlineBooking({
        sessionId,
        patientName: 'Brute Force Tester',
        age: 28,
        phone,
        visitType: 'new',
        otpCode: otp.code,
        privacyConsent: true,
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_OTP',
      status: 401,
    });
  });

  it('prevents replaying an already-verified OTP with a new idempotencyKey and clones withTransaction results safely', async () => {
    const { store, bookingService } = await createIsolatedTestContext();

    const sessionId = 'sess-otp-replay';
    await store.withTransaction((state) => {
      state.sessions.push({
        id: sessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: 'ch-alshifa',
        date: '2026-12-27',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 5,
        walkInCapacity: 2,
        capacity: 7,
        onlineBooked: 0,
        walkInBooked: 0,
        booked: 0,
        lastSerial: 0,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      });
    });

    const phone = '01717000001';
    const otp = await bookingService.requestOtp(phone);

    const first = await bookingService.createOnlineBooking({
      sessionId,
      patientName: 'First Booking',
      age: 32,
      phone,
      visitType: 'new',
      otpCode: otp.code,
      idempotencyKey: 'idem-otp-first',
      privacyConsent: true,
    });
    expect(first.appointment.serial).toBe(1);

    // Mutating returned appointment object must NOT leak into LocalJsonStore cache
    first.appointment.patientSnapshot.name = 'MUTATED_EXTERNALLY';
    const reloaded = await store.read();
    const persisted = reloaded.appointments.find(
      (a) => a.id === first.appointment.id,
    );
    expect(persisted?.patientSnapshot.name).toBe('First Booking');

    // Replaying the same verified OTP with a brand-new idempotencyKey must reject with 401 INVALID_OTP
    await expect(
      bookingService.createOnlineBooking({
        sessionId,
        patientName: 'Second Replay Booking',
        age: 33,
        phone,
        visitType: 'new',
        otpCode: otp.code,
        idempotencyKey: 'idem-otp-replay-second',
        privacyConsent: true,
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_OTP',
      status: 401,
    });
  });
});

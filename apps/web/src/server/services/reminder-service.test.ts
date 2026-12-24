// @vitest-environment node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { getDhakaTodayDate } from '@mychamber/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  GET as getPublicDoor,
  POST as postPublicDoor,
} from '@/app/api/v1/public/door/[chamberSlug]/route';
import { GET as getPanelDoorRequests } from '@/app/api/v1/panel/door-requests/route';
import { POST as postReviewDoorRequest } from '@/app/api/v1/panel/door-requests/[id]/route';
import {
  GET as getPanelReminders,
  POST as postPanelReminders,
} from '@/app/api/v1/panel/reminders/route';
import type { RealtimeEvent } from '../adapters/types';
import { LocalJsonStore } from '../adapters/local-json-store';
import { createServerContext } from '../context';
import {
  DEMO_ALSHIFA_CHAMBER_ID,
  DEMO_CAREPLUS_CHAMBER_ID,
  DEMO_DOCTOR_ID,
  createDemoSeedState,
} from '../seed/demo-seed';

const tempDirs: string[] = [];

async function createIsolatedContext() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mychamber-door-rem-'));
  tempDirs.push(dir);
  const dbPath = path.join(dir, 'db.json');
  const uploadsDir = path.join(dir, 'uploads');
  const ctx = createServerContext(dbPath, uploadsDir);
  return { ctx, dir, dbPath };
}

async function getActors(ctx: ReturnType<typeof createServerContext>) {
  const doctor = (await ctx.authAdapter.getActorFromCookie(
    ctx.authAdapter.createSessionCookie('doctor'),
  ))!;
  const assistantAlshifa = (await ctx.authAdapter.getActorFromCookie(
    ctx.authAdapter.createSessionCookie('assistant-alshifa'),
  ))!;
  const assistantCareplus = (await ctx.authAdapter.getActorFromCookie(
    ctx.authAdapter.createSessionCookie('assistant-careplus'),
  ))!;
  return { doctor, assistantAlshifa, assistantCareplus };
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );
});

describe('DoorQrService & ReminderService (Task 13)', () => {
  it('submits a pending_door request on full chamber (ch-alshifa) without OTP or consuming capacity, and rejects quota & info_only chambers with 400', async () => {
    const { ctx } = await createIsolatedContext();

    const beforeState = await ctx.store.read();
    const beforeSession = beforeState.sessions.find(
      (s) => s.chamberId === DEMO_ALSHIFA_CHAMBER_ID && s.status === 'open',
    )!;
    const initialWalkInBooked = beforeSession.walkInBooked;
    const initialBooked = beforeSession.booked;
    const initialLastSerial = beforeSession.lastSerial;

    // 1. Valid submission on full chamber (ch-alshifa) without OTP
    const submitted = await ctx.doorQrService.submitDoorRequest(
      'al-shifa-dhanmondi',
      {
        patientName: 'Rashedul Alam',
        age: 41,
        gender: 'male',
        phone: '01722334455',
        visitType: 'new',
        chiefComplaint: 'Morning headache and high BP',
        privacyConsent: true,
      },
      DEMO_DOCTOR_ID,
    );

    expect(submitted.doorRequest.status).toBe('pending_door');
    expect(submitted.doorRequest.doctorId).toBe(DEMO_DOCTOR_ID);
    expect(submitted.doorRequest.chamberId).toBe(DEMO_ALSHIFA_CHAMBER_ID);
    expect(submitted.doorRequest.sessionId).toBe(beforeSession.id);

    // Must NOT consume walkInBooked, booked, or lastSerial
    const afterState = await ctx.store.read();
    const afterSession = afterState.sessions.find(
      (s) => s.id === beforeSession.id,
    )!;
    expect(afterSession.walkInBooked).toBe(initialWalkInBooked);
    expect(afterSession.booked).toBe(initialBooked);
    expect(afterSession.lastSerial).toBe(initialLastSerial);

    // 2. Minor under 18 without guardianConsent must fail validation (400)
    await expect(
      ctx.doorQrService.submitDoorRequest(
        'al-shifa-dhanmondi',
        {
          patientName: 'Ayan Rahman',
          age: 12,
          phone: '01722334466',
          visitType: 'new',
          privacyConsent: true,
        },
        DEMO_DOCTOR_ID,
      ),
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });

    // 3. Quota chamber (ch-careplus) rejected with 400 DOOR_QR_NOT_SUPPORTED
    await expect(
      ctx.doorQrService.submitDoorRequest(
        'careplus-uttara',
        {
          patientName: 'Sadia Islam',
          age: 29,
          phone: '01722334477',
          visitType: 'new',
          privacyConsent: true,
        },
        DEMO_DOCTOR_ID,
      ),
    ).rejects.toMatchObject({
      code: 'DOOR_QR_NOT_SUPPORTED',
      status: 400,
    });

    // 4. Info-only chamber (ch-cumilla) rejected with 400 DOOR_QR_NOT_SUPPORTED
    await expect(
      ctx.doorQrService.submitDoorRequest(
        'cumilla-medical-camp',
        {
          patientName: 'Tariqul Islam',
          age: 50,
          phone: '01722334488',
          visitType: 'new',
          privacyConsent: true,
        },
        DEMO_DOCTOR_ID,
      ),
    ).rejects.toMatchObject({
      code: 'DOOR_QR_NOT_SUPPORTED',
      status: 400,
    });
  });

  it('approves a pending_door request atomically as assistant-alshifa, assigns door_qr serial, queues SMS, publishes SSE, and blocks assistant-careplus with 403 FORBIDDEN_CHAMBER', async () => {
    const { ctx } = await createIsolatedContext();
    const { assistantAlshifa, assistantCareplus } = await getActors(ctx);

    const submitted = await ctx.doorQrService.submitDoorRequest(
      'al-shifa-dhanmondi',
      {
        patientName: 'Mizanur Rahman',
        age: 48,
        gender: 'male',
        phone: '01811223344',
        visitType: 'new',
        chiefComplaint: 'Chest tightness after walking',
        privacyConsent: true,
      },
      DEMO_DOCTOR_ID,
    );

    const beforeState = await ctx.store.read();
    const beforeSession = beforeState.sessions.find(
      (s) => s.id === submitted.doorRequest.sessionId,
    )!;
    const beforeSmsCount = beforeState.notifications.length;

    // Cross-chamber assistant must be blocked with 403 FORBIDDEN_CHAMBER
    await expect(
      ctx.doorQrService.reviewDoorRequest(
        submitted.doorRequest.id,
        { action: 'approve' },
        assistantCareplus,
      ),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN_CHAMBER',
      status: 403,
    });

    // CarePlus assistant listing door requests must not see Al-Shifa requests
    const careplusList = await ctx.doorQrService.listDoorRequests(
      assistantCareplus,
    );
    expect(
      careplusList.every((r) => r.chamberId === DEMO_CAREPLUS_CHAMBER_ID),
    ).toBe(true);

    // Subscribe to SSE realtime bus
    const events: RealtimeEvent[] = [];
    const unsubscribe = ctx.realtimeBus.subscribe(DEMO_DOCTOR_ID, (evt) => {
      events.push(evt);
    });

    const approved = await ctx.doorQrService.reviewDoorRequest(
      submitted.doorRequest.id,
      { action: 'approve', feePaid: 1000 },
      assistantAlshifa,
    );
    unsubscribe();

    expect(approved.action).toBe('approve');
    if (approved.action !== 'approve') {
      throw new Error('Expected approve result');
    }

    expect(approved.doorRequest.status).toBe('approved');
    expect(approved.doorRequest.appointmentId).toBe(approved.appointment.id);
    expect(approved.appointment.source).toBe('door_qr');
    expect(approved.appointment.serial).toBe(beforeSession.lastSerial + 1);
    expect(approved.appointment.feePaid).toBe(1000);
    expect(approved.session.walkInBooked).toBe(beforeSession.walkInBooked + 1);
    expect(approved.session.booked).toBe(beforeSession.booked + 1);
    expect(approved.session.lastSerial).toBe(beforeSession.lastSerial + 1);

    // SMS queued
    const afterState = await ctx.store.read();
    expect(afterState.notifications.length).toBe(beforeSmsCount + 1);
    expect(approved.notification.recipientPhone).toBe('01811223344');
    expect(approved.notification.appointmentId).toBe(approved.appointment.id);

    // SSE queue.updated published
    expect(
      events.some(
        (e) =>
          e.type === 'queue.updated' &&
          e.sessionId === beforeSession.id &&
          e.chamberId === DEMO_ALSHIFA_CHAMBER_ID,
      ),
    ).toBe(true);
  });

  it('rejects a pending_door request without modifying session capacity or serial counters', async () => {
    const { ctx } = await createIsolatedContext();
    const { assistantAlshifa } = await getActors(ctx);

    const submitted = await ctx.doorQrService.submitDoorRequest(
      'al-shifa-dhanmondi',
      {
        patientName: 'Nayeem Hossain',
        age: 26,
        phone: '01911223344',
        visitType: 'new',
        privacyConsent: true,
      },
      DEMO_DOCTOR_ID,
    );

    const beforeState = await ctx.store.read();
    const beforeSession = beforeState.sessions.find(
      (s) => s.id === submitted.doorRequest.sessionId,
    )!;

    const rejected = await ctx.doorQrService.reviewDoorRequest(
      submitted.doorRequest.id,
      { action: 'reject', reason: 'Walk-in desk closed for evening' },
      assistantAlshifa,
    );

    expect(rejected.action).toBe('reject');
    expect(rejected.doorRequest.status).toBe('rejected');
    expect(rejected.doorRequest.rejectionReason).toBe(
      'Walk-in desk closed for evening',
    );

    const afterState = await ctx.store.read();
    const afterSession = afterState.sessions.find(
      (s) => s.id === beforeSession.id,
    )!;
    expect(afterSession.walkInBooked).toBe(beforeSession.walkInBooked);
    expect(afterSession.booked).toBe(beforeSession.booked);
    expect(afterSession.lastSerial).toBe(beforeSession.lastSerial);
  });

  it('queues same_day_reminder and follow_up_reminder idempotently with 0 duplicates on repeat runs', async () => {
    const { ctx } = await createIsolatedContext();
    const now = new Date();
    const tomorrowStr = new Date(now.getTime() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    // Add a visit whose followUpDate is tomorrow (within 1 day) to verify both today & tomorrow follow-ups
    await ctx.store.withTransaction((state) => {
      state.visits.push({
        id: 'vis-tomorrow-followup',
        doctorId: DEMO_DOCTOR_ID,
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        patientId: 'pat-0001',
        appointmentId: 'apt-past-tomorrow-fu',
        visitType: 'follow_up',
        doctorNote: 'Recheck lipid profile tomorrow',
        followUpDate: tomorrowStr,
        createdAt: now.toISOString(),
      });
    });

    const firstRun = await ctx.reminderService.processDue(DEMO_DOCTOR_ID, now);

    // Seed has 3 active today appointments with status booked/arrived (apt-demo-3 arrived, apt-demo-5 booked, apt-demo-6 booked)
    expect(firstRun.sameDayQueued).toBe(3);
    // Seed has vis-past-2 with followUpDate = todayStr, plus vis-tomorrow-followup with followUpDate = tomorrowStr
    expect(firstRun.followUpQueued).toBe(2);
    expect(firstRun.totalQueued).toBe(5);
    expect(
      firstRun.notifications.filter((n) => n.template === 'same_day_reminder')
        .length,
    ).toBe(3);
    expect(
      firstRun.notifications.filter((n) => n.template === 'follow_up_reminder')
        .length,
    ).toBe(2);

    const afterFirstCount = (await ctx.store.read()).notifications.length;

    // Second run at the same timestamp MUST create 0 duplicate notifications
    const secondRun = await ctx.reminderService.processDue(DEMO_DOCTOR_ID, now);
    expect(secondRun.sameDayQueued).toBe(0);
    expect(secondRun.followUpQueued).toBe(0);
    expect(secondRun.totalQueued).toBe(0);
    expect(secondRun.notifications).toHaveLength(0);

    const afterSecondCount = (await ctx.store.read()).notifications.length;
    expect(afterSecondCount).toBe(afterFirstCount);
  });

  it('LocalJsonStore gracefully initializes doorRequests: [] when reading an older JSON state without doorRequests', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mychamber-legacy-db-'));
    tempDirs.push(dir);
    const dbPath = path.join(dir, 'legacy.json');

    const legacyState = createDemoSeedState() as unknown as Record<
      string,
      unknown
    >;
    delete legacyState.doorRequests;
    await fs.writeFile(dbPath, JSON.stringify(legacyState, null, 2), 'utf8');

    const store = new LocalJsonStore(dbPath);
    const loaded = await store.read();

    expect(Array.isArray(loaded.doorRequests)).toBe(true);
    expect(loaded.doorRequests).toEqual([]);
  });

  it('exercises Door QR and Reminders HTTP routes end-to-end with auth, chamber scoping, and idempotency', async () => {
    const { ctx } = await createIsolatedContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      const alshifaCookie = `mychamber_session=${ctx.authAdapter.createSessionCookie('assistant-alshifa')}`;
      const careplusCookie = `mychamber_session=${ctx.authAdapter.createSessionCookie('assistant-careplus')}`;

      // 1. Public GET /api/v1/public/door/al-shifa-dhanmondi succeeds; quota returns 400
      const infoRes = await getPublicDoor(
        new NextRequest('http://localhost/api/v1/public/door/al-shifa-dhanmondi'),
        { params: Promise.resolve({ chamberSlug: 'al-shifa-dhanmondi' }) },
      );
      expect(infoRes.status).toBe(200);

      const quotaRes = await getPublicDoor(
        new NextRequest('http://localhost/api/v1/public/door/careplus-uttara'),
        { params: Promise.resolve({ chamberSlug: 'careplus-uttara' }) },
      );
      expect(quotaRes.status).toBe(400);

      // 2. Public POST /api/v1/public/door/al-shifa-dhanmondi creates 201 pending_door
      const createRes = await postPublicDoor(
        new NextRequest('http://localhost/api/v1/public/door/al-shifa-dhanmondi', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            patientName: 'Sultana Razia',
            age: 37,
            phone: '01733445566',
            visitType: 'new',
            privacyConsent: true,
          }),
        }),
        { params: Promise.resolve({ chamberSlug: 'al-shifa-dhanmondi' }) },
      );
      expect(createRes.status).toBe(201);
      const createdBody = (await createRes.json()) as {
        doorRequest: { id: string; status: string };
      };
      expect(createdBody.doorRequest.status).toBe('pending_door');

      // 3. Unauthenticated GET /api/v1/panel/door-requests returns 401
      const unauthRes = await getPanelDoorRequests(
        new NextRequest('http://localhost/api/v1/panel/door-requests'),
      );
      expect(unauthRes.status).toBe(401);

      // 4. CarePlus assistant gets 403 trying to approve Al-Shifa door request
      const forbiddenRes = await postReviewDoorRequest(
        new NextRequest(
          `http://localhost/api/v1/panel/door-requests/${createdBody.doorRequest.id}`,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              cookie: careplusCookie,
            },
            body: JSON.stringify({ action: 'approve' }),
          },
        ),
        { params: Promise.resolve({ id: createdBody.doorRequest.id }) },
      );
      expect(forbiddenRes.status).toBe(403);

      // 5. Al-Shifa assistant approves door request -> 200 with door_qr appointment
      const approveRes = await postReviewDoorRequest(
        new NextRequest(
          `http://localhost/api/v1/panel/door-requests/${createdBody.doorRequest.id}`,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              cookie: alshifaCookie,
            },
            body: JSON.stringify({ action: 'approve' }),
          },
        ),
        { params: Promise.resolve({ id: createdBody.doorRequest.id }) },
      );
      expect(approveRes.status).toBe(200);
      const approveBody = (await approveRes.json()) as {
        appointment: { source: string; serial: number };
      };
      expect(approveBody.appointment.source).toBe('door_qr');

      // 6. POST /api/v1/panel/reminders { action: 'process_due' } runs idempotently
      const remFirstRes = await postPanelReminders(
        new NextRequest('http://localhost/api/v1/panel/reminders', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: alshifaCookie,
          },
          body: JSON.stringify({ action: 'process_due' }),
        }),
      );
      expect(remFirstRes.status).toBe(200);
      const remFirstBody = (await remFirstRes.json()) as {
        totalQueued: number;
      };
      expect(remFirstBody.totalQueued).toBeGreaterThan(0);

      const remSecondRes = await postPanelReminders(
        new NextRequest('http://localhost/api/v1/panel/reminders', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: alshifaCookie,
          },
          body: JSON.stringify({ action: 'process_due' }),
        }),
      );
      expect(remSecondRes.status).toBe(200);
      const remSecondBody = (await remSecondRes.json()) as {
        totalQueued: number;
      };
      expect(remSecondBody.totalQueued).toBe(0);

      // 7. GET /api/v1/panel/reminders returns outbox summary
      const outboxRes = await getPanelReminders(
        new NextRequest('http://localhost/api/v1/panel/reminders', {
          headers: { cookie: alshifaCookie },
        }),
      );
      expect(outboxRes.status).toBe(200);
      const outboxBody = (await outboxRes.json()) as {
        notifications: unknown[];
        summary: { total: number; sameDayReminders: number };
      };
      expect(outboxBody.notifications.length).toBeGreaterThan(0);
      expect(outboxBody.summary.sameDayReminders).toBeGreaterThan(0);
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });

  it('excludes otp_verification SMS from getOutbox for all roles and fails closed for assistants on cross-chamber or unmapped SMS', async () => {
    const { ctx } = await createIsolatedContext();
    const { doctor, assistantAlshifa, assistantCareplus } = await getActors(ctx);

    // 1. Trigger a real OTP challenge (writes an otp_verification notification with plaintext code)
    const otp = await ctx.bookingService.requestOtp('01799887766', DEMO_DOCTOR_ID);
    expect(otp.notification.template).toBe('otp_verification');

    // 2. Queue an unmapped non-appointment SMS notification and an Al-Shifa appointment reminder
    await ctx.smsAdapter.queueSms({
      doctorId: DEMO_DOCTOR_ID,
      recipientPhone: '01799887755',
      template: 'general_notice',
      message: 'General doctor broadcast without appointmentId',
    });
    await ctx.smsAdapter.queueSms({
      doctorId: DEMO_DOCTOR_ID,
      appointmentId: 'apt-unmapped-ghost',
      recipientPhone: '01799887744',
      template: 'same_day_reminder',
      message: 'Orphaned appointment reminder',
    });
    await ctx.reminderService.processDue(DEMO_DOCTOR_ID, new Date());

    // 3. Doctor outbox must NEVER expose otp_verification notifications
    const doctorOutbox = await ctx.reminderService.getOutbox(doctor, 100);
    expect(
      doctorOutbox.notifications.some((n) => n.template === 'otp_verification'),
    ).toBe(false);
    expect(
      doctorOutbox.notifications.some((n) => n.message.includes(otp.code)),
    ).toBe(false);

    // 4. Al-Shifa assistant sees Al-Shifa appointment & follow-up reminders, but NEVER OTP or unmapped SMS
    const alshifaOutbox = await ctx.reminderService.getOutbox(
      assistantAlshifa,
      100,
    );
    expect(alshifaOutbox.notifications.length).toBeGreaterThan(0);
    expect(
      alshifaOutbox.notifications.some((n) => n.template === 'otp_verification'),
    ).toBe(false);
    expect(
      alshifaOutbox.notifications.some((n) => n.template === 'general_notice'),
    ).toBe(false);
    expect(
      alshifaOutbox.notifications.some(
        (n) => n.appointmentId === 'apt-unmapped-ghost',
      ),
    ).toBe(false);
    // Still resolves Al-Shifa follow_up_reminder via visit mapping
    expect(
      alshifaOutbox.notifications.some(
        (n) => n.template === 'follow_up_reminder',
      ),
    ).toBe(true);

    // 5. CarePlus assistant sees ZERO Al-Shifa notifications, ZERO OTPs, and ZERO unmapped notifications
    const careplusOutbox = await ctx.reminderService.getOutbox(
      assistantCareplus,
      100,
    );
    expect(careplusOutbox.notifications).toHaveLength(0);
    expect(careplusOutbox.summary.total).toBe(0);
  });

  it('resolves Door QR requests using either canonical chamber slug or slugified English name', async () => {
    const { ctx } = await createIsolatedContext();

    const infoByAlias = await ctx.doorQrService.getDoorChamberInfo(
      'al-shifa-personal-chamber',
      DEMO_DOCTOR_ID,
    );
    expect(infoByAlias.chamber.id).toBe(DEMO_ALSHIFA_CHAMBER_ID);
    expect(infoByAlias.chamber.slug).toBe('al-shifa-dhanmondi');

    const submitted = await ctx.doorQrService.submitDoorRequest(
      'al-shifa-personal-chamber',
      {
        patientName: 'Sadia Islam',
        age: 29,
        phone: '01755667788',
        visitType: 'new',
        privacyConsent: true,
      },
      DEMO_DOCTOR_ID,
    );
    expect(submitted.chamber.id).toBe(DEMO_ALSHIFA_CHAMBER_ID);
    expect(submitted.doorRequest.status).toBe('pending_door');
  });

  it('rejects Door QR submitDoorRequest with non-today sessionId (400 SESSION_NOT_TODAY) and prefers canonical slug over slugified name', async () => {
    const { ctx } = await createIsolatedContext();

    // Create an explicit tomorrow open session for Al-Shifa
    const tomorrowSessionId = 'sess-alshifa-tomorrow-door-guard';
    const tomorrowDate = getDhakaTodayDate(
      new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    );
    await ctx.store.withTransaction((draft) => {
      draft.sessions.push({
        id: tomorrowSessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        date: tomorrowDate,
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 10,
        walkInCapacity: 5,
        capacity: 15,
        onlineBooked: 0,
        walkInBooked: 0,
        booked: 0,
        lastSerial: 0,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      });
    });

    await expect(
      ctx.doorQrService.submitDoorRequest(
        'al-shifa-dhanmondi',
        {
          sessionId: tomorrowSessionId,
          patientName: 'Future Session Walkin',
          age: 31,
          phone: '01766778899',
          visitType: 'new',
          privacyConsent: true,
        },
        DEMO_DOCTOR_ID,
      ),
    ).rejects.toMatchObject({
      code: 'SESSION_NOT_TODAY',
      status: 400,
    });

    // Blank slug must reject with 404 CHAMBER_NOT_FOUND
    await expect(
      ctx.doorQrService.getDoorChamberInfo('   ', DEMO_DOCTOR_ID),
    ).rejects.toMatchObject({
      code: 'CHAMBER_NOT_FOUND',
      status: 404,
    });

    // Canonical slug precedence: if chamber A has name matching slug of chamber B, exact slug wins
    await ctx.store.withTransaction((draft) => {
      const alshifa = draft.chambers.find(
        (c) => c.id === DEMO_ALSHIFA_CHAMBER_ID,
      )!;
      // Add another active chamber earlier in array whose slugified name collides with alshifa's canonical slug
      draft.chambers.unshift({
        ...alshifa,
        id: 'ch-name-collision',
        slug: 'other-unique-slug',
        name: { en: 'Al Shifa Dhanmondi', bn: 'আল-শিফা ধানমন্ডি' },
      });
    });

    const resolved = await ctx.doorQrService.getDoorChamberInfo(
      'al-shifa-dhanmondi',
      DEMO_DOCTOR_ID,
    );
    expect(resolved.chamber.id).toBe(DEMO_ALSHIFA_CHAMBER_ID);
  });
});

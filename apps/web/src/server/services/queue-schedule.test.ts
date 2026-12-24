import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { getDhakaTodayDate } from '@mychamber/shared';
import {
  DEMO_ALSHIFA_CHAMBER_ID,
  DEMO_CAREPLUS_CHAMBER_ID,
  DEMO_DOCTOR_ID,
} from '../seed/demo-seed';
import type { Actor } from '../adapters/types';
import { createServerContext } from '../context';
import { DomainError } from './booking-service';
import { GET as getPublicSites } from '@/app/api/v1/public/sites/route';
import { GET as getPublicQueue } from '@/app/api/v1/public/queue/[token]/route';
import { POST as postPanelLogin } from '@/app/api/v1/panel/auth/login/route';
import { GET as getPanelToday } from '@/app/api/v1/panel/sessions/today/route';
import { GET as getEventStream } from '@/app/api/v1/events/stream/route';

const tempDirs: string[] = [];

async function createIsolatedContext() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mychamber-t4-'));
  tempDirs.push(dir);
  const dbPath = path.join(dir, 'db.json');
  return createServerContext(dbPath);
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );
});

async function getActor(
  ctx: ReturnType<typeof createServerContext>,
  accountId: 'doctor' | 'assistant-alshifa' | 'assistant-careplus',
): Promise<Actor> {
  const cookie = ctx.authAdapter.createSessionCookie(accountId);
  const actor = await ctx.authAdapter.getActorFromCookie(cookie);
  if (!actor) {
    throw new Error(`Expected actor for ${accountId}`);
  }
  return actor;
}

describe('QueueService, PatientFeeService, ScheduleService & ContentService', () => {
  it('QueueService.next completes in_consultation, calls lowest queueOrder arrived, guards booked-only with NO_ARRIVED_PATIENTS (409), and records undo snapshot', async () => {
    const ctx = await createIsolatedContext();
    const assistant = await getActor(ctx, 'assistant-alshifa');

    const stateBefore = await ctx.store.read();
    const todaySession = stateBefore.sessions.find(
      (s) => s.chamberId === DEMO_ALSHIFA_CHAMBER_ID && s.status === 'open',
    );
    expect(todaySession).toBeDefined();
    const sessionId = todaySession!.id;

    // Seed has apt-demo-2 (in_consultation, serial 2) and apt-demo-3 (arrived, serial 3), apt-demo-5/6 (booked)
    const firstNext = await ctx.queueService.next(sessionId, assistant);
    expect(firstNext.completed?.id).toBe('apt-demo-2');
    expect(firstNext.completed?.status).toBe('done');
    expect(firstNext.completed?.doneAt).toBeDefined();
    expect(firstNext.called?.id).toBe('apt-demo-3');
    expect(firstNext.called?.status).toBe('in_consultation');
    expect(firstNext.session.currentSerial).toBe(3);

    const stateAfterFirst = await ctx.store.read();
    expect(
      stateAfterFirst.undoSnapshots.filter((u) => u.sessionId === sessionId)
        .length,
    ).toBeGreaterThanOrEqual(1);

    // Now no arrived patients remain, only booked (apt-demo-5, apt-demo-6)
    await expect(
      ctx.queueService.next(sessionId, assistant),
    ).rejects.toMatchObject({
      code: 'NO_ARRIVED_PATIENTS',
      status: 409,
    });

    // Ensure apt-demo-3 was NOT marked done when NO_ARRIVED_PATIENTS threw
    const stateAfterGuard = await ctx.store.read();
    const apt3 = stateAfterGuard.appointments.find((a) => a.id === 'apt-demo-3');
    expect(apt3?.status).toBe('in_consultation');

    // Confirming callBookedAnyway calls the earliest booked patient (serial 5)
    const secondNext = await ctx.queueService.next(sessionId, assistant, {
      callBookedAnyway: true,
    });
    expect(secondNext.completed?.id).toBe('apt-demo-3');
    expect(secondNext.completed?.status).toBe('done');
    expect(secondNext.called?.id).toBe('apt-demo-5');
    expect(secondNext.called?.status).toBe('in_consultation');
    expect(secondNext.session.currentSerial).toBe(5);
  });

  it('QueueService.undo restores previous session and appointment state and writes an AuditLog', async () => {
    const ctx = await createIsolatedContext();
    const assistant = await getActor(ctx, 'assistant-alshifa');

    const stateBefore = await ctx.store.read();
    const todaySession = stateBefore.sessions.find(
      (s) => s.chamberId === DEMO_ALSHIFA_CHAMBER_ID && s.status === 'open',
    )!;
    const sessionId = todaySession.id;

    await ctx.queueService.next(sessionId, assistant);

    const undone = await ctx.queueService.undo(sessionId, assistant);
    expect(undone.session.currentSerial).toBe(2);

    const stateAfterUndo = await ctx.store.read();
    const apt2 = stateAfterUndo.appointments.find((a) => a.id === 'apt-demo-2');
    const apt3 = stateAfterUndo.appointments.find((a) => a.id === 'apt-demo-3');
    expect(apt2?.status).toBe('in_consultation');
    expect(apt3?.status).toBe('arrived');

    const undoAudit = stateAfterUndo.auditLogs.find(
      (log) => log.action === 'queue_undo' && log.targetId === sessionId,
    );
    expect(undoAudit).toBeDefined();
    expect(undoAudit?.actorId).toBe(assistant.accountId);
  });

  it('QueueService.skip shifts queueOrder down by doctor.lateSkipOffset (2) and setPriority moves ahead with mandatory priorityReason without changing serial', async () => {
    const ctx = await createIsolatedContext();
    const assistant = await getActor(ctx, 'assistant-alshifa');

    const sessionId = 'sess-skip-priority';
    await ctx.store.withTransaction((state) => {
      state.sessions.push({
        id: sessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        date: '2026-12-29',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 10,
        walkInCapacity: 10,
        capacity: 20,
        onlineBooked: 0,
        walkInBooked: 4,
        booked: 0,
        lastSerial: 0,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      });
    });

    const p1 = await ctx.bookingService.createPanelBooking(
      {
        sessionId,
        patientName: 'First Patient',
        age: 35,
        phone: '01721000001',
        visitType: 'new',
        source: 'walk_in',
      },
      assistant,
    );
    const p2 = await ctx.bookingService.createPanelBooking(
      {
        sessionId,
        patientName: 'Second Patient',
        age: 40,
        phone: '01721000002',
        visitType: 'new',
        source: 'walk_in',
      },
      assistant,
    );
    const p3 = await ctx.bookingService.createPanelBooking(
      {
        sessionId,
        patientName: 'Third Patient',
        age: 45,
        phone: '01721000003',
        visitType: 'new',
        source: 'walk_in',
      },
      assistant,
    );
    const p4 = await ctx.bookingService.createPanelBooking(
      {
        sessionId,
        patientName: 'Fourth Urgent',
        age: 72,
        phone: '01721000004',
        visitType: 'new',
        source: 'walk_in',
      },
      assistant,
    );

    // Skip P1: shifts down by lateSkipOffset = 2 (behind P2 and P3, ahead of P4)
    const skipped = await ctx.queueService.skip(p1.appointment.id, assistant);
    expect(skipped.appointment.status).toBe('skipped');
    expect(skipped.appointment.queueOrder).toBeGreaterThan(
      p3.appointment.queueOrder,
    );
    expect(skipped.appointment.queueOrder).toBeLessThan(
      p4.appointment.queueOrder,
    );

    // setPriority requires non-empty reason
    await expect(
      ctx.queueService.setPriority(p4.appointment.id, '   ', assistant),
    ).rejects.toBeInstanceOf(DomainError);

    // setPriority moves P4 ahead of waiting queue while keeping serial = 4
    const prioritized = await ctx.queueService.setPriority(
      p4.appointment.id,
      'Elderly chest discomfort',
      assistant,
    );
    expect(prioritized.appointment.serial).toBe(4);
    expect(prioritized.appointment.priorityReason).toBe(
      'Elderly chest discomfort',
    );
    expect(prioritized.appointment.queueOrder).toBeLessThan(
      p2.appointment.queueOrder,
    );

    // Next call picks P4 (serial 4) first!
    const called = await ctx.queueService.next(sessionId, assistant);
    expect(called.called?.id).toBe(p4.appointment.id);
    expect(called.called?.serial).toBe(4);
  });

  it('QueueService.endSession rejects UNSETTLED_APPOINTMENTS (400), accepts no_show/cancelled/reschedule (+1 override), records cashVariance, and locks session', async () => {
    const ctx = await createIsolatedContext();
    const assistant = await getActor(ctx, 'assistant-alshifa');

    const sourceSessionId = 'sess-end-source';
    const nextSessionId = 'sess-end-next';
    await ctx.store.withTransaction((state) => {
      state.sessions.push(
        {
          id: sourceSessionId,
          doctorId: DEMO_DOCTOR_ID,
          chamberId: DEMO_ALSHIFA_CHAMBER_ID,
          date: '2026-12-27',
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
        {
          id: nextSessionId,
          doctorId: DEMO_DOCTOR_ID,
          chamberId: DEMO_ALSHIFA_CHAMBER_ID,
          date: '2026-12-29',
          startTime: '17:00',
          endTime: '21:00',
          onlineCapacity: 1,
          walkInCapacity: 0,
          capacity: 1,
          onlineBooked: 1,
          walkInBooked: 0,
          booked: 1,
          lastSerial: 1,
          currentSerial: 0,
          delayMinutes: 0,
          status: 'open',
        },
      );
    });

    const b1 = await ctx.bookingService.createPanelBooking(
      {
        sessionId: sourceSessionId,
        patientName: 'Paid & Rescheduled',
        age: 50,
        phone: '01731000001',
        visitType: 'new',
        source: 'walk_in',
        feePaid: 1000,
      },
      assistant,
    );
    const b2 = await ctx.bookingService.createPanelBooking(
      {
        sessionId: sourceSessionId,
        patientName: 'No Show Patient',
        age: 38,
        phone: '01731000002',
        visitType: 'new',
        source: 'phone',
      },
      assistant,
    );
    const b3 = await ctx.bookingService.createPanelBooking(
      {
        sessionId: sourceSessionId,
        patientName: 'Cancelled Patient',
        age: 29,
        phone: '01731000003',
        visitType: 'new',
        source: 'phone',
      },
      assistant,
    );

    // Rejects with UNSETTLED_APPOINTMENTS (400) if unsettled remain
    await expect(
      ctx.queueService.endSession(
        sourceSessionId,
        { countedCash: 950, settlements: [] },
        assistant,
      ),
    ).rejects.toMatchObject({
      code: 'UNSETTLED_APPOINTMENTS',
      status: 400,
    });

    // Settle all 3: reschedule b1 into full nextSessionId (capacity override +1), no_show b2, cancel b3
    const ended = await ctx.queueService.endSession(
      sourceSessionId,
      {
        countedCash: 950,
        settlements: [
          {
            appointmentId: b1.appointment.id,
            action: 'reschedule',
            targetSessionId: nextSessionId,
          },
          { appointmentId: b2.appointment.id, action: 'no_show' },
          { appointmentId: b3.appointment.id, action: 'cancelled' },
        ],
        notes: '50 BDT coin shortage noted at desk',
      },
      assistant,
    );

    expect(ended.session.status).toBe('ended');
    expect(ended.session.expectedCash).toBe(1000);
    expect(ended.session.countedCash).toBe(950);
    expect(ended.session.cashVariance).toBe(-50);
    expect(ended.session.endedAt).toBeDefined();

    const stateAfter = await ctx.store.read();
    const endAudit = stateAfter.auditLogs.find(
      (log) => log.action === 'session_ended' && log.targetId === sourceSessionId,
    );
    expect(endAudit?.metadata?.notes).toBe('50 BDT coin shortage noted at desk');
    const movedApt = stateAfter.appointments.find(
      (a) => a.id === b1.appointment.id,
    );
    const nextSess = stateAfter.sessions.find((s) => s.id === nextSessionId);
    expect(movedApt?.sessionId).toBe(nextSessionId);
    expect(movedApt?.status).toBe('booked');
    expect(movedApt?.serial).toBe(2);
    expect(nextSess?.capacity).toBe(2);
    expect(nextSess?.booked).toBe(2);
  });

  it('PatientFeeService finds distinct family members on shared phone and blocks cash summary when canViewCash is false', async () => {
    const ctx = await createIsolatedContext();
    const assistant = await getActor(ctx, 'assistant-alshifa');
    const doctor = await getActor(ctx, 'doctor');

    const matches = await ctx.patientFeeService.searchByPhoneOrNo(
      DEMO_DOCTOR_ID,
      '01711000001',
    );
    expect(matches.map((p) => p.patientNo).sort()).toEqual([
      'PAT-0001',
      'PAT-0002',
    ]);

    const todayStr = getDhakaTodayDate();
    const allowedSummary = await ctx.patientFeeService.getDailyCashSummary(
      assistant,
      todayStr,
    );
    expect(allowedSummary.totalCollected).toBe(1600);

    // Disable canViewCash for assistants
    await ctx.contentService.updateSettings(doctor, {
      assistantPermissions: {
        canViewCash: false,
      },
    });

    await expect(
      ctx.patientFeeService.getDailyCashSummary(assistant, todayStr),
    ).rejects.toMatchObject({
      status: 403,
    });
  });

  it('ScheduleService.ensureUpcomingSessions is idempotent, saveWeeklyRule rejects overlaps & <30m gaps, and addHoliday previews & cancels with SMS', async () => {
    const ctx = await createIsolatedContext();
    const doctor = await getActor(ctx, 'doctor');

    const firstRun = await ctx.scheduleService.ensureUpcomingSessions(
      DEMO_DOCTOR_ID,
      30,
    );
    const secondRun = await ctx.scheduleService.ensureUpcomingSessions(
      DEMO_DOCTOR_ID,
      30,
    );
    expect(firstRun.length).toBeGreaterThan(2);
    expect(secondRun).toHaveLength(firstRun.length);
    expect(secondRun.map((s) => s.id)).toEqual(firstRun.map((s) => s.id));

    // Overlap check: Al-Shifa already has Saturday (6) 17:00-21:00
    await expect(
      ctx.scheduleService.saveWeeklyRule(doctor, {
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        weekday: 6,
        weekOfMonth: 'all',
        biweeklyParity: 'every',
        startTime: '18:00',
        endTime: '20:00',
        onlineCapacity: 10,
        walkInCapacity: 5,
      }),
    ).rejects.toMatchObject({
      code: 'SCHEDULE_CONFLICT',
      status: 409,
    });

    // Short travel gap (< 30m): CarePlus has Sunday (0) 16:00-19:00; adding Al-Shifa Sunday 19:15-21:00 has only 15m gap
    await expect(
      ctx.scheduleService.saveWeeklyRule(doctor, {
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        weekday: 0,
        weekOfMonth: 'all',
        biweeklyParity: 'every',
        startTime: '19:15',
        endTime: '21:00',
        onlineCapacity: 10,
        walkInCapacity: 5,
      }),
    ).rejects.toMatchObject({
      code: 'SCHEDULE_CONFLICT',
      status: 409,
    });

    // Leave/Holiday preview + cancel_and_notify
    const todayStr = getDhakaTodayDate();
    const preview = await ctx.scheduleService.addHoliday(doctor, {
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      from: todayStr,
      to: todayStr,
      message: { en: 'Doctor conference', bn: 'চিকিৎসক সম্মেলন' },
      action: 'preview',
    });
    // Seeded Al-Shifa today session has 5 active bookings (1 done + 1 in_consultation + 1 arrived + 1 skipped + 2 booked = 5 unsettled/active)
    expect(preview.affectedCount).toBe(5);

    const applied = await ctx.scheduleService.addHoliday(doctor, {
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      from: todayStr,
      to: todayStr,
      message: { en: 'Doctor conference', bn: 'চিকিৎসক সম্মেলন' },
      action: 'cancel_and_notify',
    });
    expect(applied.affectedCount).toBe(5);

    const outbox = await ctx.smsAdapter.getOutbox(DEMO_DOCTOR_ID);
    const holidaySms = outbox.filter((n) => n.template === 'holiday_cancelled');
    expect(holidaySms).toHaveLength(5);
  });

  it('Public queue & waiting room views never leak other patients names, phones, or private visit notes', async () => {
    const ctx = await createIsolatedContext();

    const waitingRoom = await ctx.queueService.getWaitingRoomQueue(
      DEMO_DOCTOR_ID,
      DEMO_ALSHIFA_CHAMBER_ID,
    );
    const waitingJson = JSON.stringify(waitingRoom);
    expect(waitingJson).not.toContain('Mahmudul Karim');
    expect(waitingJson).not.toContain('01711000001');
    expect(waitingJson).not.toContain('Nazma Akter');
    expect(waitingRoom.sessions[0]?.currentSerial).toBe(2);

    const publicQueue = await ctx.queueService.getPublicQueueStatus(
      DEMO_DOCTOR_ID,
      'DEMO-TRK-0005',
    );
    const publicQueueJson = JSON.stringify(publicQueue);
    expect(publicQueue.serial).toBe(5);
    expect(publicQueue.currentSerial).toBe(2);
    expect(publicQueue.isEstimate).toBe(true);
    expect(publicQueueJson).not.toContain('Mahmudul Karim');
    expect(publicQueueJson).not.toContain('01711000001');

    const siteData = await ctx.contentService.getPublicSiteData(DEMO_DOCTOR_ID);
    const siteJson = JSON.stringify(siteData);
    expect(siteJson).not.toContain('01711000001');
    expect(siteJson).not.toContain('BP 150/94');
  });

  it('HTTP /api/v1/* handlers enforce auth, serve public endpoints without PII leaks, and stream SSE events', async () => {
    const ctx = await createIsolatedContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      // Unauthenticated panel request -> 401
      const unauthRes = await getPanelToday(
        new NextRequest('http://localhost/api/v1/panel/sessions/today'),
      );
      expect(unauthRes.status).toBe(401);

      // Login sets signed HttpOnly cookie
      const loginRes = await postPanelLogin(
        new NextRequest('http://localhost/api/v1/panel/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ accountId: 'assistant-alshifa' }),
        }),
      );
      expect(loginRes.status).toBe(200);
      const cookiePair = loginRes.headers.get('set-cookie')?.split(';')[0];
      expect(cookiePair).toContain('mychamber_session=');

      // Authenticated panel request -> 200 scoped to Al-Shifa
      const authedRes = await getPanelToday(
        new NextRequest('http://localhost/api/v1/panel/sessions/today', {
          headers: { cookie: cookiePair ?? '' },
        }),
      );
      expect(authedRes.status).toBe(200);
      const workspace = (await authedRes.json()) as {
        chambers: Array<{ id: string }>;
      };
      expect(workspace.chambers.map((c) => c.id)).toEqual(['ch-alshifa']);

      // Public sites route -> 200 and no phone leaks
      const sitesRes = await getPublicSites();
      expect(sitesRes.status).toBe(200);
      const sitesText = await sitesRes.text();
      expect(sitesText).not.toContain('01711000001');

      // Public queue token -> 200
      const queueRes = await getPublicQueue(
        new NextRequest('http://localhost/api/v1/public/queue/DEMO-TRK-0005'),
        { params: Promise.resolve({ token: 'DEMO-TRK-0005' }) },
      );
      expect(queueRes.status).toBe(200);
      const queueBody = (await queueRes.json()) as {
        serial: number;
        isEstimate: boolean;
      };
      expect(queueBody.serial).toBe(5);
      expect(queueBody.isEstimate).toBe(true);

      // SSE stream emits initial connected event
      const controller = new AbortController();
      const sseRes = await getEventStream(
        new NextRequest('http://localhost/api/v1/events/stream', {
          signal: controller.signal,
        }),
      );
      expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
      const reader = sseRes.body!.getReader();
      const firstChunk = await reader.read();
      const decoded = new TextDecoder().decode(firstChunk.value);
      expect(decoded).toContain('event: connected');
      controller.abort();
      await reader.cancel().catch(() => undefined);
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });

  it('SSE stream rejects out-of-scope ?chamberId with 403, filters cross-chamber events, and redacts cash fields when canViewCash is false', async () => {
    const ctx = await createIsolatedContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      const doctor = await getActor(ctx, 'doctor');
      await ctx.contentService.updateSettings(doctor, {
        assistantPermissions: { canViewCash: false },
      });

      const loginRes = await postPanelLogin(
        new NextRequest('http://localhost/api/v1/panel/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ accountId: 'assistant-alshifa' }),
        }),
      );
      const cookiePair = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

      // Out-of-scope chamberId query param -> 403
      const forbiddenSse = await getEventStream(
        new NextRequest(
          `http://localhost/api/v1/events/stream?chamberId=${DEMO_CAREPLUS_CHAMBER_ID}`,
          { headers: { cookie: cookiePair } },
        ),
      );
      expect(forbiddenSse.status).toBe(403);

      // Unfiltered assistant stream drops cross-chamber events & strips cash fields
      const controller = new AbortController();
      const sseRes = await getEventStream(
        new NextRequest('http://localhost/api/v1/events/stream', {
          headers: { cookie: cookiePair },
          signal: controller.signal,
        }),
      );
      expect(sseRes.status).toBe(200);
      const reader = sseRes.body!.getReader();
      const decoder = new TextDecoder();

      // Consume initial connected event
      const first = await reader.read();
      expect(decoder.decode(first.value)).toContain('event: connected');

      // Publish cross-chamber event (must be dropped) followed by allowed-chamber cash event
      ctx.realtimeBus.publish(DEMO_DOCTOR_ID, {
        type: 'queue.updated',
        chamberId: DEMO_CAREPLUS_CHAMBER_ID,
        sessionId: 'sess-other-chamber',
        payload: { currentSerial: 99 },
      });
      ctx.realtimeBus.publish(DEMO_DOCTOR_ID, {
        type: 'session.ended',
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        sessionId: 'sess-alshifa-test',
        payload: {
          status: 'ended',
          expectedCash: 2500,
          countedCash: 2450,
          cashVariance: -50,
        },
      });

      const nextChunk = await reader.read();
      const text = decoder.decode(nextChunk.value);
      expect(text).toContain('event: session.ended');
      expect(text).not.toContain('sess-other-chamber');
      expect(text).not.toContain('expectedCash');
      expect(text).not.toContain('countedCash');
      expect(text).not.toContain('cashVariance');

      controller.abort();
      await reader.cancel().catch(() => undefined);
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });

  it('ScheduleService.saveWeeklyRule scopes conflict detection by doctorId so other tenants rules do not conflict', async () => {
    const ctx = await createIsolatedContext();
    const doctor = await getActor(ctx, 'doctor');

    await ctx.store.withTransaction((state) => {
      state.scheduleRules.push({
        id: 'rule-other-doctor-thu',
        doctorId: 'dr-other-tenant',
        chamberId: 'ch-other-tenant',
        weekday: 4,
        weekOfMonth: 'all',
        biweeklyParity: 'every',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 15,
        walkInCapacity: 5,
        active: true,
      });
    });

    const saved = await ctx.scheduleService.saveWeeklyRule(doctor, {
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      weekday: 4,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '17:00',
      endTime: '21:00',
      onlineCapacity: 15,
      walkInCapacity: 5,
    });
    expect(saved.rule.doctorId).toBe(DEMO_DOCTOR_ID);
    expect(saved.rule.weekday).toBe(4);
  });

  it('QueueService.endSession blocks cross-chamber reschedule with 403 and redacts cash fields when canViewCash is false', async () => {
    const ctx = await createIsolatedContext();
    const doctor = await getActor(ctx, 'doctor');
    const assistant = await getActor(ctx, 'assistant-alshifa');

    const alshifaSessionId = 'sess-end-alshifa-guard';
    const careplusSessionId = 'sess-end-careplus-target';

    await ctx.store.withTransaction((state) => {
      state.sessions.push(
        {
          id: alshifaSessionId,
          doctorId: DEMO_DOCTOR_ID,
          chamberId: DEMO_ALSHIFA_CHAMBER_ID,
          date: '2026-12-27',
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
        {
          id: careplusSessionId,
          doctorId: DEMO_DOCTOR_ID,
          chamberId: DEMO_CAREPLUS_CHAMBER_ID,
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
      );
    });

    const booking = await ctx.bookingService.createPanelBooking(
      {
        sessionId: alshifaSessionId,
        patientName: 'Cross Chamber Guard',
        age: 42,
        phone: '01741000001',
        visitType: 'new',
        source: 'walk_in',
        feePaid: 1000,
      },
      assistant,
    );

    // Rescheduling into CarePlus session (outside assistant-alshifa chamberIds) -> 403
    await expect(
      ctx.queueService.endSession(
        alshifaSessionId,
        {
          countedCash: 1000,
          settlements: [
            {
              appointmentId: booking.appointment.id,
              action: 'reschedule',
              targetSessionId: careplusSessionId,
            },
          ],
        },
        assistant,
      ),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN_CHAMBER',
      status: 403,
    });

    // Source session remains open
    const afterRejected = await ctx.store.read();
    expect(
      afterRejected.sessions.find((s) => s.id === alshifaSessionId)?.status,
    ).toBe('open');

    // Disable canViewCash and end session with no_show -> cash fields omitted in response
    await ctx.contentService.updateSettings(doctor, {
      assistantPermissions: { canViewCash: false },
    });

    const ended = await ctx.queueService.endSession(
      alshifaSessionId,
      {
        countedCash: 900,
        settlements: [
          { appointmentId: booking.appointment.id, action: 'no_show' },
        ],
      },
      assistant,
    );
    expect(ended.session.status).toBe('ended');
    expect(ended.session.expectedCash).toBeUndefined();
    expect(ended.session.countedCash).toBeUndefined();
    expect(ended.session.cashVariance).toBeUndefined();
  });

  it('QueueService.endSession accurately sums upfront panel fee + subsequent recordPayment without dropping prior session cash', async () => {
    const ctx = await createIsolatedContext();
    const doctor = await getActor(ctx, 'doctor');
    const assistant = await getActor(ctx, 'assistant-alshifa');

    const sessionId = 'sess-cash-reconcile';
    await ctx.store.withTransaction((state) => {
      state.sessions.push({
        id: sessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        date: '2026-12-28',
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
        // Simulate pre-existing baseline cash recorded prior to new payments
        expectedCash: 500,
      });
    });

    // Upfront feePaid = 600 + subsequent recordPayment = 400
    const b1 = await ctx.bookingService.createPanelBooking(
      {
        sessionId,
        patientName: 'Upfront Fee Patient',
        age: 40,
        phone: '01751000001',
        visitType: 'new',
        source: 'walk_in',
        feePaid: 600,
      },
      assistant,
    );
    const b2 = await ctx.bookingService.createPanelBooking(
      {
        sessionId,
        patientName: 'Later Payment Patient',
        age: 35,
        phone: '01751000002',
        visitType: 'follow_up',
        source: 'walk_in',
      },
      assistant,
    );
    await ctx.patientFeeService.recordPayment(assistant, {
      appointmentId: b2.appointment.id,
      amount: 400,
    });

    // Settle both and end session: baseline 500 + 600 + 400 = 1500 expectedCash
    const ended = await ctx.queueService.endSession(
      sessionId,
      {
        countedCash: 1500,
        settlements: [
          { appointmentId: b1.appointment.id, action: 'done' },
          { appointmentId: b2.appointment.id, action: 'done' },
        ],
      },
      doctor,
    );
    expect(ended.session.expectedCash).toBe(1500);
    expect(ended.session.cashVariance).toBe(0);
  });

  it('SSE stream drops chamberless events for assistants and dynamically redacts cash fields when canViewCash is revoked mid-stream', async () => {
    const ctx = await createIsolatedContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      const doctor = await getActor(ctx, 'doctor');
      // Ensure canViewCash starts as true
      await ctx.contentService.updateSettings(doctor, {
        assistantPermissions: { canViewCash: true },
      });

      const loginRes = await postPanelLogin(
        new NextRequest('http://localhost/api/v1/panel/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ accountId: 'assistant-alshifa' }),
        }),
      );
      const cookiePair =
        loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

      const controller = new AbortController();
      const sseRes = await getEventStream(
        new NextRequest('http://localhost/api/v1/events/stream', {
          headers: { cookie: cookiePair },
          signal: controller.signal,
        }),
      );
      expect(sseRes.status).toBe(200);
      const reader = sseRes.body!.getReader();
      const decoder = new TextDecoder();

      // Consume initial connected event
      const connectedChunk = await reader.read();
      expect(decoder.decode(connectedChunk.value)).toContain('event: connected');

      // 1. Publish a chamberless event (must be dropped for assistants) followed by an allowed cash event
      ctx.realtimeBus.publish(DEMO_DOCTOR_ID, {
        type: 'queue.updated',
        payload: { secretGlobalNotice: 'should-be-dropped' },
      });
      ctx.realtimeBus.publish(DEMO_DOCTOR_ID, {
        type: 'session.updated',
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        sessionId: 'sess-alshifa-live',
        payload: { expectedCash: 1800, feePaid: 800 },
      });

      const firstEvt = await reader.read();
      const firstText = decoder.decode(firstEvt.value);
      expect(firstText).not.toContain('should-be-dropped');
      expect(firstText).toContain('event: session.updated');
      expect(firstText).toContain('"expectedCash":1800');
      expect(firstText).toContain('"feePaid":800');

      // 2. Revoke canViewCash while stream stays open
      await ctx.contentService.updateSettings(doctor, {
        assistantPermissions: { canViewCash: false },
      });

      // 3. Publish another cash event on the SAME open stream -> cash fields must now be redacted
      ctx.realtimeBus.publish(DEMO_DOCTOR_ID, {
        type: 'session.ended',
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        sessionId: 'sess-alshifa-live',
        payload: {
          status: 'ended',
          expectedCash: 2500,
          countedCash: 2500,
          cashVariance: 0,
        },
      });

      const secondEvt = await reader.read();
      const secondText = decoder.decode(secondEvt.value);
      expect(secondText).toContain('event: session.ended');
      expect(secondText).not.toContain('expectedCash');
      expect(secondText).not.toContain('countedCash');
      expect(secondText).not.toContain('cashVariance');

      controller.abort();
      await reader.cancel().catch(() => undefined);
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });

  it('PatientFeeService.searchByPhoneOrNo fails closed when actor is omitted and exposes notes to doctor actor', async () => {
    const ctx = await createIsolatedContext();
    const doctor = await getActor(ctx, 'doctor');

    const withoutActor = await ctx.patientFeeService.searchByPhoneOrNo(
      DEMO_DOCTOR_ID,
      '01711000001',
    );
    const pat1NoActor = withoutActor.find((p) => p.patientNo === 'PAT-0001');
    expect(pat1NoActor).toBeDefined();
    expect(pat1NoActor?.visits.every((v) => v.doctorNote === undefined)).toBe(
      true,
    );
    expect(pat1NoActor?.reports).toEqual([]);

    const asDoctor = await ctx.patientFeeService.searchByPhoneOrNo(
      DEMO_DOCTOR_ID,
      '01711000001',
      doctor,
    );
    const pat1Doctor = asDoctor.find((p) => p.patientNo === 'PAT-0001');
    expect(pat1Doctor?.visits.some((v) => Boolean(v.doctorNote))).toBe(true);
  });

  it('QueueService.skip prefers chamber.lateSkipOffset over doctor.lateSkipOffset and ScheduleService ignores added exceptions when matching weekly rule cancellations', async () => {
    const ctx = await createIsolatedContext();
    const doctor = await getActor(ctx, 'doctor');

    // Set doctor.lateSkipOffset = 1, chamber.lateSkipOffset = 3
    await ctx.contentService.updateSettings(doctor, {
      lateSkipOffset: 1,
      chambers: [{ id: DEMO_ALSHIFA_CHAMBER_ID, lateSkipOffset: 3 }],
    });

    const sessionId = 'sess-skip-precedence';
    await ctx.store.withTransaction((state) => {
      state.sessions.push({
        id: sessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        date: '2026-12-29',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 10,
        walkInCapacity: 10,
        capacity: 20,
        onlineBooked: 0,
        walkInBooked: 0,
        booked: 0,
        lastSerial: 0,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      });
    });

    const createdIds: string[] = [];
    for (let i = 1; i <= 5; i += 1) {
      const b = await ctx.bookingService.createPanelBooking(
        {
          sessionId,
          patientName: `Skip Precedence ${i}`,
          age: 30 + i,
          phone: `0179100000${i}`,
          visitType: 'new',
          source: 'walk_in',
        },
        doctor,
      );
      createdIds.push(b.appointment.id);
    }

    const skipped = await ctx.queueService.skip(createdIds[0]!, doctor);
    // Offset 3 moves serial #1 (queueOrder 100) between serial #4 (400) and #5 (500) => 450
    // (Whereas doctor offset 1 would have placed it at 250)
    expect(skipped.appointment.queueOrder).toBe(450);

    // ScheduleService: an 'added' exception earlier in the array must NOT shadow a 'cancelled' exception on the same chamber+date
    const upcoming = await ctx.scheduleService.ensureUpcomingSessions(
      DEMO_DOCTOR_ID,
      14,
    );
    const futureAlshifa = upcoming.find(
      (s) =>
        s.chamberId === DEMO_ALSHIFA_CHAMBER_ID && s.startTime === '17:00',
    )!;
    expect(futureAlshifa).toBeDefined();

    await ctx.store.withTransaction((state) => {
      // Remove existing generated session for that date, then add 'added' BEFORE 'cancelled'
      state.sessions = state.sessions.filter(
        (s) =>
          !(
            s.chamberId === DEMO_ALSHIFA_CHAMBER_ID &&
            s.date === futureAlshifa.date
          ),
      );
      state.scheduleExceptions.push(
        {
          id: 'exc-added-morning',
          doctorId: DEMO_DOCTOR_ID,
          chamberId: DEMO_ALSHIFA_CHAMBER_ID,
          date: futureAlshifa.date,
          type: 'added',
          startTime: '09:00',
          endTime: '11:00',
          onlineCapacity: 5,
          walkInCapacity: 5,
        },
        {
          id: 'exc-cancel-evening',
          doctorId: DEMO_DOCTOR_ID,
          chamberId: DEMO_ALSHIFA_CHAMBER_ID,
          date: futureAlshifa.date,
          type: 'cancelled',
          reason: 'Evening cancelled, morning added',
        },
      );
    });

    const regenerated = await ctx.scheduleService.ensureUpcomingSessions(
      DEMO_DOCTOR_ID,
      14,
    );
    const sessionsThatDay = regenerated.filter(
      (s) =>
        s.chamberId === DEMO_ALSHIFA_CHAMBER_ID &&
        s.date === futureAlshifa.date,
    );
    expect(sessionsThatDay.map((s) => s.startTime)).toEqual(['09:00']);
  });
});

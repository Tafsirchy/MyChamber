import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { NextRequest } from 'next/server';
import { getDhakaTodayDate } from '@mychamber/shared';
import { AppProviders } from '@/components/providers/app-providers';
import {
  ScheduleEditorView,
  type ScheduleOverviewData,
} from '@/components/panel/schedule-editor-view';
import {
  LeaveCalendarView,
  type LeaveCalendarData,
} from '@/components/panel/leave-calendar-view';
import { PanelShell } from '@/components/panel/panel-shell';
import {
  GET as getSchedule,
  POST as postSchedule,
} from '@/app/api/v1/panel/schedule/route';
import { POST as postLeave } from '@/app/api/v1/panel/leave/route';
import { DEMO_SESSION_COOKIE_NAME } from '@/server/adapters/auth-adapter';
import { createServerContext } from '@/server/context';
import type { Actor } from '@/server/adapters/types';
import {
  createDemoSeedState,
  DEMO_ALSHIFA_CHAMBER_ID,
  DEMO_CAREPLUS_CHAMBER_ID,
  DEMO_CUMILLA_CHAMBER_ID,
  DEMO_DOCTOR_ID,
} from '@/server/seed/demo-seed';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/panel/schedule',
}));

const tempDirs: string[] = [];

async function createIsolatedContext() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mychamber-t10-'));
  tempDirs.push(dir);
  const dbPath = path.join(dir, 'db.json');
  return createServerContext(dbPath);
}

const DOCTOR_ACTOR: Actor = {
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
};

const ASSISTANT_ACTOR: Actor = {
  accountId: 'assistant-alshifa',
  authUserId: 'assistant-alshifa',
  doctorId: DEMO_DOCTOR_ID,
  role: 'assistant',
  name: 'Karim Uddin (Al-Shifa Desk)',
  chamberIds: [DEMO_ALSHIFA_CHAMBER_ID],
};

function buildScheduleOverviewFixture(): ScheduleOverviewData {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  return {
    chambers: seed.chambers,
    scheduleRules: seed.scheduleRules,
    scheduleExceptions: [
      {
        id: 'exc-seed-1',
        doctorId: DEMO_DOCTOR_ID,
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        date: '2026-12-28',
        type: 'modified',
        startTime: '18:00',
        endTime: '21:30',
        onlineCapacity: 15,
        walkInCapacity: 10,
        reason: 'Evening academic seminar',
      },
    ],
    sessions: seed.sessions,
    holidays: [
      {
        id: 'hol-seed-1',
        doctorId: DEMO_DOCTOR_ID,
        chamberId: null,
        from: '2027-01-10',
        to: '2027-01-11',
        message: {
          en: 'Annual cardiology conference',
          bn: 'বার্ষিক কার্ডিওলজি সম্মেলন',
        },
        createdAt: '2026-12-24T12:00:00.000Z',
      },
    ],
  };
}

function buildLeaveFixture(): LeaveCalendarData {
  const overview = buildScheduleOverviewFixture();
  return {
    chambers: overview.chambers,
    holidays: overview.holidays,
  };
}

describe('Task 10: Weekly Multi-Place Schedule Editor & Leave Calendar', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(
      tempDirs
        .splice(0)
        .map((dir) => fs.rm(dir, { recursive: true, force: true })),
    );
  });

  it('displays conflict error inline on 409 SCHEDULE_CONFLICT and preserves all user-entered weekly rule form values', async () => {
    const initialData = buildScheduleOverviewFixture();
    const conflictMessage =
      'Only 15 min travel gap with 16:00-19:00 at chamber ch-careplus (minimum 30 min).';

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        error: {
          code: 'SCHEDULE_CONFLICT',
          message: conflictMessage,
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <ScheduleEditorView actor={DOCTOR_ACTOR} initialData={initialData} />
      </AppProviders>,
    );

    const chamberSelect = screen.getByLabelText(
      /^Chamber$/i,
    ) as HTMLSelectElement;
    const weekdaySelect = screen.getByLabelText(
      /^Weekday$/i,
    ) as HTMLSelectElement;
    const startTimeInput = screen.getByLabelText(
      /^Start Time$/i,
    ) as HTMLInputElement;
    const endTimeInput = screen.getByLabelText(
      /^End Time$/i,
    ) as HTMLInputElement;
    const onlineCapInput = screen.getByLabelText(
      /^Online Capacity$/i,
    ) as HTMLInputElement;
    const walkInCapInput = screen.getByLabelText(
      /^Walk-in Capacity$/i,
    ) as HTMLInputElement;

    fireEvent.change(chamberSelect, {
      target: { value: DEMO_ALSHIFA_CHAMBER_ID },
    });
    fireEvent.change(weekdaySelect, { target: { value: '0' } });
    fireEvent.change(startTimeInput, { target: { value: '19:15' } });
    fireEvent.change(endTimeInput, { target: { value: '21:00' } });
    fireEvent.change(onlineCapInput, { target: { value: '14' } });
    fireEvent.change(walkInCapInput, { target: { value: '8' } });

    fireEvent.click(
      screen.getByRole('button', { name: /Save Weekly Rule/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/panel/schedule',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(conflictMessage);
    });

    // Strict input preservation invariant: every single entered field value remains intact
    expect(chamberSelect.value).toBe(DEMO_ALSHIFA_CHAMBER_ID);
    expect(weekdaySelect.value).toBe('0');
    expect(startTimeInput.value).toBe('19:15');
    expect(endTimeInput.value).toBe('21:00');
    expect(onlineCapInput.value).toBe('14');
    expect(walkInCapInput.value).toBe('8');
  });

  it('ScheduleEditorView renders ZERO Coral buttons, shows multi-place chambers with booking-mode badges, weekly rules, one-off exception form, and 30-day session preview', () => {
    const initialData = buildScheduleOverviewFixture();

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <ScheduleEditorView actor={DOCTOR_ACTOR} initialData={initialData} />
      </AppProviders>,
    );

    // Multi-place chambers with booking-mode badges (full, quota, info_only)
    const chambersSection = screen.getByTestId('schedule-chambers-list');
    expect(chambersSection.textContent).toContain('Al-Shifa Personal Chamber');
    expect(chambersSection.textContent).toContain('CarePlus Diagnostic Centre');
    expect(chambersSection.textContent).toContain('Cumilla Medical Camp');
    expect(chambersSection.textContent).toContain('Full Booking');
    expect(chambersSection.textContent).toContain('Online Quota');
    expect(chambersSection.textContent).toContain('Info Only');

    // Weekly rules list
    const rulesList = screen.getByTestId('weekly-rules-list');
    expect(rulesList.textContent).toContain('Sat');
    expect(rulesList.textContent).toContain('5:00 PM');

    // One-off exception form + saved exception
    expect(screen.getByTestId('schedule-exception-form')).toBeTruthy();
    expect(
      screen.getByTestId('schedule-exceptions-list').textContent,
    ).toContain('Evening academic seminar');

    // 30-day generated session preview
    const previewSection = screen.getByTestId('upcoming-sessions-preview');
    expect(previewSection.textContent).toContain('Al-Shifa Personal Chamber');
    expect(previewSection.textContent).toContain('Open');

    // ZERO Coral (--action) buttons anywhere in ScheduleEditorView
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);
  });

  it('LeaveCalendarView previews affected bookings first, displays affectedCount & affected sessions, offers Migrate vs Cancel before confirming, and renders ZERO Coral buttons', async () => {
    const initialData = buildLeaveFixture();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          action: 'preview',
          affectedCount: 5,
          affectedBookings: 5,
          affectedSessionCount: 1,
          affectedSessions: [
            {
              id: 'sess-alshifa-today',
              chamberId: DEMO_ALSHIFA_CHAMBER_ID,
              date: '2026-12-24',
              startTime: '17:00',
              endTime: '21:00',
              bookedCount: 5,
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          action: 'migrate_and_notify',
          holiday: {
            id: 'hol-new-1',
            doctorId: DEMO_DOCTOR_ID,
            chamberId: DEMO_ALSHIFA_CHAMBER_ID,
            from: '2026-12-24',
            to: '2026-12-24',
            message: {
              en: 'Doctor conference',
              bn: 'চিকিৎসক সম্মেলন',
            },
            createdAt: '2026-12-24T12:00:00.000Z',
          },
          affectedCount: 5,
          affectedBookings: 5,
          migratedCount: 5,
          cancelledFallbackCount: 0,
          migratedBookings: [
            {
              appointmentId: 'apt-demo-2',
              previousSessionId: 'sess-alshifa-today',
              targetSessionId: 'sess-alshifa-next',
              targetDate: '2026-12-26',
              targetStartTime: '17:00',
              newSerial: 1,
              patientName: 'Nazma Akter',
            },
          ],
          cancelledSessions: [
            { id: 'sess-alshifa-today', chamberId: DEMO_ALSHIFA_CHAMBER_ID },
          ],
          notifications: [
            {
              id: 'noti-1',
              doctorId: DEMO_DOCTOR_ID,
              appointmentId: 'apt-demo-2',
              channel: 'sms',
              recipientPhone: '01711000002',
              template: 'holiday_rescheduled',
              message:
                'Your appointment has been moved to 2026-12-26 (17:00) with new Serial #1.',
              sendAt: '2026-12-24T12:00:00.000Z',
              status: 'queued',
              attempts: 0,
              createdAt: '2026-12-24T12:00:00.000Z',
            },
          ],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <LeaveCalendarView actor={DOCTOR_ACTOR} initialData={initialData} />
      </AppProviders>,
    );

    // Confirm buttons must not be clickable before previewing
    expect(
      screen.queryByRole('button', { name: /Migrate Bookings & Notify/i }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Cancel Bookings & Notify/i }),
    ).toBeNull();

    // Fill leave form
    fireEvent.change(screen.getByLabelText(/Chamber Scope/i), {
      target: { value: DEMO_ALSHIFA_CHAMBER_ID },
    });
    fireEvent.change(screen.getByLabelText(/From Date/i), {
      target: { value: '2026-12-24' },
    });
    fireEvent.change(screen.getByLabelText(/To Date/i), {
      target: { value: '2026-12-24' },
    });
    fireEvent.change(screen.getByLabelText(/Notice \(English\)/i), {
      target: { value: 'Doctor conference' },
    });
    fireEvent.change(screen.getByLabelText(/Notice \(Bangla\)/i), {
      target: { value: 'চিকিৎসক সম্মেলন' },
    });

    // Step 1: Preview
    fireEvent.click(
      screen.getByRole('button', { name: /Preview Affected Bookings/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [, firstInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(firstInit.body))).toMatchObject({
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      from: '2026-12-24',
      to: '2026-12-24',
      action: 'preview',
    });

    // Verify exact affectedCount, affected sessions list, and BOTH action buttons
    await waitFor(() => {
      expect(screen.getByTestId('leave-affected-count').textContent).toContain(
        '5',
      );
    });
    expect(
      screen.getByTestId('leave-affected-sessions').textContent,
    ).toContain('Al-Shifa Personal Chamber');

    const migrateBtn = screen.getByRole('button', {
      name: /Migrate Bookings & Notify/i,
    });
    const cancelBtn = screen.getByRole('button', {
      name: /Cancel Bookings & Notify/i,
    });
    expect(migrateBtn).toBeTruthy();
    expect(cancelBtn).toBeTruthy();

    // Step 2: Confirm Migrate Bookings & Notify
    fireEvent.click(migrateBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    const [, secondInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(secondInit.body))).toMatchObject({
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      from: '2026-12-24',
      to: '2026-12-24',
      action: 'migrate_and_notify',
    });

    await waitFor(() => {
      expect(screen.getByTestId('leave-sms-summary').textContent).toContain(
        '01711000002',
      );
    });

    // ZERO Coral (--action) buttons anywhere in LeaveCalendarView
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);
  });

  it('guards ScheduleEditorView and LeaveCalendarView with shared bilingual DoctorAccessNotice for assistants', () => {
    const scheduleData = buildScheduleOverviewFixture();
    const leaveData = buildLeaveFixture();

    const { rerender } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PanelShell
          actor={ASSISTANT_ACTOR}
          chambers={[scheduleData.chambers[0]!]}
        >
          <ScheduleEditorView
            actor={ASSISTANT_ACTOR}
            initialData={scheduleData}
          />
        </PanelShell>
      </AppProviders>,
    );

    expect(screen.getByTestId('doctor-access-notice')).toBeTruthy();
    expect(screen.queryByTestId('weekly-rule-form')).toBeNull();

    rerender(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PanelShell
          actor={ASSISTANT_ACTOR}
          chambers={[leaveData.chambers[0]!]}
        >
          <LeaveCalendarView actor={ASSISTANT_ACTOR} initialData={leaveData} />
        </PanelShell>
      </AppProviders>,
    );

    expect(screen.getByTestId('doctor-access-notice')).toBeTruthy();
    expect(screen.queryByTestId('leave-form')).toBeNull();
  });

  it('ScheduleService.addHoliday with action=migrate_and_notify moves active bookings into next open session, increments capacity if needed, and queues rescheduled SMS notices', async () => {
    const ctx = await createIsolatedContext();
    const doctorCookie = ctx.authAdapter.createSessionCookie('doctor');
    const doctor = (await ctx.authAdapter.getActorFromCookie(doctorCookie))!;

    const todayStr = getDhakaTodayDate();
    const futureDate = getDhakaTodayDate(
      new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
    );

    // Ensure a tight-capacity next open session exists immediately after today so capacity rollover is deterministic on any weekday
    const nextSessionId = 'sess-alshifa-tight-target';
    await ctx.store.withTransaction((state) => {
      state.sessions = state.sessions.filter(
        (s) =>
          !(s.chamberId === DEMO_ALSHIFA_CHAMBER_ID && s.date > todayStr),
      );
      state.scheduleRules = state.scheduleRules.map((r) =>
        r.chamberId === DEMO_ALSHIFA_CHAMBER_ID ? { ...r, active: false } : r,
      );
      state.sessions.push({
        id: nextSessionId,
        doctorId: DEMO_DOCTOR_ID,
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        date: futureDate,
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 1,
        walkInCapacity: 1,
        capacity: 2,
        onlineBooked: 1,
        walkInBooked: 1,
        booked: 2,
        lastSerial: 2,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      });
    });

    const result = await ctx.scheduleService.addHoliday(doctor, {
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      from: todayStr,
      to: todayStr,
      message: {
        en: 'Medical conference',
        bn: 'মেডিকেল সম্মেলন',
      },
      action: 'migrate_and_notify',
    });

    expect(result.action).toBe('migrate_and_notify');
    if (result.action !== 'migrate_and_notify') {
      throw new Error('Expected migrate_and_notify result');
    }
    // Seeded Al-Shifa today session has 5 active bookings (in_consultation, arrived, skipped, 2 booked)
    expect(result.affectedCount).toBe(5);
    expect(result.migratedCount).toBe(5);
    expect(result.notifications).toHaveLength(5);
    expect(
      result.notifications.every((n) => n.template === 'holiday_rescheduled'),
    ).toBe(true);

    const stateAfter = await ctx.store.read();
    const targetSession = stateAfter.sessions.find(
      (s) => s.id === nextSessionId,
    )!;
    // Started at booked=2, capacity=2 -> after migrating 5 bookings, booked=7 and capacity >= 7
    expect(targetSession.booked).toBe(7);
    expect(targetSession.capacity).toBeGreaterThanOrEqual(7);
    expect(targetSession.lastSerial).toBe(7);

    const migratedApts = stateAfter.appointments.filter(
      (a) => a.sessionId === nextSessionId,
    );
    expect(migratedApts).toHaveLength(5);
    expect(migratedApts.every((a) => a.status === 'booked')).toBe(true);
    expect(migratedApts.map((a) => a.serial).sort((a, b) => a - b)).toEqual([
      3, 4, 5, 6, 7,
    ]);

    const outbox = await ctx.smsAdapter.getOutbox(DEMO_DOCTOR_ID);
    const rescheduledSms = outbox.filter(
      (n) => n.template === 'holiday_rescheduled',
    );
    expect(rescheduledSms).toHaveLength(5);
  });

  it('POST /api/v1/panel/schedule supports kind=exception and POST /api/v1/panel/leave returns 200 on preview and 201 on migrate_and_notify', async () => {
    const ctx = await createIsolatedContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      const doctorToken = ctx.authAdapter.createSessionCookie('doctor');
      const doctorCookie = `${DEMO_SESSION_COOKIE_NAME}=${doctorToken}`;
      const futureDate = getDhakaTodayDate(
        new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      );

      const getRes = await getSchedule(
        new NextRequest('http://localhost/api/v1/panel/schedule', {
          headers: { cookie: doctorCookie },
        }),
      );
      expect(getRes.status).toBe(200);
      const getJson = (await getRes.json()) as {
        chambers: unknown[];
        scheduleRules: unknown[];
        scheduleExceptions: unknown[];
        sessions: unknown[];
        holidays: unknown[];
      };
      expect(Array.isArray(getJson.chambers)).toBe(true);
      expect(Array.isArray(getJson.scheduleRules)).toBe(true);
      expect(Array.isArray(getJson.scheduleExceptions)).toBe(true);
      expect(Array.isArray(getJson.sessions)).toBe(true);
      expect(Array.isArray(getJson.holidays)).toBe(true);

      const excRes = await postSchedule(
        new NextRequest('http://localhost/api/v1/panel/schedule', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: doctorCookie,
          },
          body: JSON.stringify({
            kind: 'exception',
            chamberId: DEMO_ALSHIFA_CHAMBER_ID,
            date: futureDate,
            type: 'added',
            startTime: '10:00',
            endTime: '13:00',
            onlineCapacity: 12,
            walkInCapacity: 6,
            reason: 'Extra morning consultation session',
          }),
        }),
      );
      expect(excRes.status).toBe(201);
      const excJson = (await excRes.json()) as {
        exception: { type: string; date: string };
        sessions: Array<{ date: string; startTime: string }>;
      };
      expect(excJson.exception.type).toBe('added');
      expect(
        excJson.sessions.some(
          (s) => s.date === futureDate && s.startTime === '10:00',
        ),
      ).toBe(true);

      const todayStr = getDhakaTodayDate();
      const previewRes = await postLeave(
        new NextRequest('http://localhost/api/v1/panel/leave', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: doctorCookie,
          },
          body: JSON.stringify({
            chamberId: DEMO_ALSHIFA_CHAMBER_ID,
            from: todayStr,
            to: todayStr,
            message: { en: 'Family event', bn: 'পারিবারিক অনুষ্ঠান' },
            action: 'preview',
          }),
        }),
      );
      expect(previewRes.status).toBe(200);

      const migrateRes = await postLeave(
        new NextRequest('http://localhost/api/v1/panel/leave', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: doctorCookie,
          },
          body: JSON.stringify({
            chamberId: DEMO_ALSHIFA_CHAMBER_ID,
            from: todayStr,
            to: todayStr,
            message: { en: 'Family event', bn: 'পারিবারিক অনুষ্ঠান' },
            action: 'migrate_and_notify',
          }),
        }),
      );
      expect(migrateRes.status).toBe(201);
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });

  it('saveException rejects overlap and <30m travel gap against an unmaterialized weekly rule with 409 SCHEDULE_CONFLICT', async () => {
    const ctx = await createIsolatedContext();
    const doctorCookie = ctx.authAdapter.createSessionCookie('doctor');
    const doctor = (await ctx.authAdapter.getActorFromCookie(doctorCookie))!;

    // Pick a Sunday > 40 days out (unmaterialized, beyond default 30-day window) where CarePlus has rule-careplus-sun (16:00-19:00)
    const probe = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000);
    while (probe.getUTCDay() !== 0) {
      probe.setUTCDate(probe.getUTCDate() + 1);
    }
    const farSunday = probe.toISOString().slice(0, 10);

    // Confirm no session is materialized on farSunday yet
    const before = await ctx.store.read();
    expect(before.sessions.some((s) => s.date === farSunday)).toBe(false);

    // Overlap with unmaterialized CarePlus Sunday 16:00-19:00 -> 409 SCHEDULE_CONFLICT
    await expect(
      ctx.scheduleService.saveException(doctor, {
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        date: farSunday,
        type: 'added',
        startTime: '17:00',
        endTime: '18:30',
        onlineCapacity: 10,
        walkInCapacity: 5,
      }),
    ).rejects.toMatchObject({
      code: 'SCHEDULE_CONFLICT',
      status: 409,
    });

    // <30m inter-chamber travel gap (15m after CarePlus 16:00-19:00) -> 409 SCHEDULE_CONFLICT
    await expect(
      ctx.scheduleService.saveException(doctor, {
        chamberId: DEMO_ALSHIFA_CHAMBER_ID,
        date: farSunday,
        type: 'added',
        startTime: '19:15',
        endTime: '21:00',
        onlineCapacity: 10,
        walkInCapacity: 5,
      }),
    ).rejects.toMatchObject({
      code: 'SCHEDULE_CONFLICT',
      status: 409,
    });
  });

  it('saveException with type=cancelled cancels active bookings on that date and queues SMS notifications with zero orphaned active appointments', async () => {
    const ctx = await createIsolatedContext();
    const doctorCookie = ctx.authAdapter.createSessionCookie('doctor');
    const doctor = (await ctx.authAdapter.getActorFromCookie(doctorCookie))!;
    const todayStr = getDhakaTodayDate();

    const stateBefore = await ctx.store.read();
    const todaySession = stateBefore.sessions.find(
      (s) => s.chamberId === DEMO_ALSHIFA_CHAMBER_ID && s.date === todayStr,
    )!;
    expect(todaySession).toBeDefined();

    const result = await ctx.scheduleService.saveException(doctor, {
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      date: todayStr,
      type: 'cancelled',
      reason: 'Emergency hospital duty',
    });

    // Seeded Al-Shifa today session has 5 active bookings (in_consultation, arrived, skipped, 2 booked)
    expect(result.affectedCount).toBe(5);
    expect(result.notifications).toHaveLength(5);
    expect(
      result.notifications.every((n) => n.template === 'holiday_cancelled'),
    ).toBe(true);

    const stateAfter = await ctx.store.read();
    const cancelledSession = stateAfter.sessions.find(
      (s) => s.id === todaySession.id,
    );
    expect(cancelledSession?.status).toBe('cancelled');

    const activeStatuses = new Set([
      'booked',
      'arrived',
      'in_consultation',
      'skipped',
    ]);
    const orphaned = stateAfter.appointments.filter(
      (a) => a.sessionId === todaySession.id && activeStatuses.has(a.status),
    );
    expect(orphaned).toHaveLength(0);

    const outbox = await ctx.smsAdapter.getOutbox(DEMO_DOCTOR_ID);
    const cancelSms = outbox.filter((n) => n.template === 'holiday_cancelled');
    expect(cancelSms).toHaveLength(5);
  });

  it('multi-day addHoliday migrate_and_notify preserves chronological (date, startTime, queueOrder, serial) order across Day 1 and Day 2', async () => {
    const ctx = await createIsolatedContext();
    const doctorCookie = ctx.authAdapter.createSessionCookie('doctor');
    const doctor = (await ctx.authAdapter.getActorFromCookie(doctorCookie))!;
    const assistantCookie =
      ctx.authAdapter.createSessionCookie('assistant-alshifa');
    const assistant = (await ctx.authAdapter.getActorFromCookie(
      assistantCookie,
    ))!;

    const day1 = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const day2 = new Date(Date.now() + 11 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const day3Target = new Date(Date.now() + 12 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    await ctx.store.withTransaction((state) => {
      // Clear any conflicting future Al-Shifa sessions around days 10-15 so target is deterministic
      state.sessions = state.sessions.filter(
        (s) => !(s.chamberId === DEMO_ALSHIFA_CHAMBER_ID && s.date >= day1),
      );
      state.sessions.push(
        {
          id: 'sess-multiday-1',
          doctorId: DEMO_DOCTOR_ID,
          chamberId: DEMO_ALSHIFA_CHAMBER_ID,
          date: day1,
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
        },
        {
          id: 'sess-multiday-2',
          doctorId: DEMO_DOCTOR_ID,
          chamberId: DEMO_ALSHIFA_CHAMBER_ID,
          date: day2,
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
        },
        {
          id: 'sess-multiday-target',
          doctorId: DEMO_DOCTOR_ID,
          chamberId: DEMO_ALSHIFA_CHAMBER_ID,
          date: day3Target,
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
        },
      );
    });

    // Book Day 2 first in DB order so insertion order alone would be wrong if not sorted by session date!
    const d2p1 = await ctx.bookingService.createPanelBooking(
      {
        sessionId: 'sess-multiday-2',
        patientName: 'Day2 Patient One',
        age: 34,
        phone: '01755000021',
        visitType: 'new',
        source: 'walk_in',
      },
      assistant,
    );
    const d2p2 = await ctx.bookingService.createPanelBooking(
      {
        sessionId: 'sess-multiday-2',
        patientName: 'Day2 Patient Two',
        age: 35,
        phone: '01755000022',
        visitType: 'new',
        source: 'walk_in',
      },
      assistant,
    );
    const d1p1 = await ctx.bookingService.createPanelBooking(
      {
        sessionId: 'sess-multiday-1',
        patientName: 'Day1 Patient One',
        age: 41,
        phone: '01755000011',
        visitType: 'new',
        source: 'walk_in',
      },
      assistant,
    );
    const d1p2 = await ctx.bookingService.createPanelBooking(
      {
        sessionId: 'sess-multiday-1',
        patientName: 'Day1 Patient Two',
        age: 42,
        phone: '01755000012',
        visitType: 'new',
        source: 'walk_in',
      },
      assistant,
    );

    const migrated = await ctx.scheduleService.addHoliday(doctor, {
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      from: day1,
      to: day2,
      message: { en: 'Two-day symposium', bn: 'দুই দিনের সিম্পোজিয়াম' },
      action: 'migrate_and_notify',
    });

    expect(migrated.action).toBe('migrate_and_notify');
    if (migrated.action !== 'migrate_and_notify') {
      throw new Error('Expected migrate_and_notify');
    }
    expect(migrated.migratedCount).toBe(4);

    // Day 1 serials (#1, #2) must precede Day 2 serials (#3, #4) without interleaving!
    expect(
      migrated.migratedBookings.map((m) => ({
        id: m.appointmentId,
        serial: m.newSerial,
      })),
    ).toEqual([
      { id: d1p1.appointment.id, serial: 1 },
      { id: d1p2.appointment.id, serial: 2 },
      { id: d2p1.appointment.id, serial: 3 },
      { id: d2p2.appointment.id, serial: 4 },
    ]);
  });
});

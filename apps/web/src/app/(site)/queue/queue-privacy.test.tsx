import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { AppProviders } from '@/components/providers/app-providers';
import { DoctorAccessNotice } from '@/components/panel/doctor-access-notice';
import {
  DoctorDashboardView,
  type DoctorOverviewData,
} from '@/components/panel/doctor-dashboard-view';
import { PanelShell } from '@/components/panel/panel-shell';
import type { TodayWorkspaceData } from '@/components/panel/types';
import {
  WaitingRoomQueueView,
  type WaitingRoomQueueData,
} from '@/components/site/waiting-room-queue-view';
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
  usePathname: () => '/panel/doctor',
}));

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

function buildWaitingRoomFixture(): {
  queue: WaitingRoomQueueData;
  seedPatients: Array<{ name: string; phone: string }>;
  chambers: ReturnType<typeof createDemoSeedState>['chambers'];
} {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  const alshifa = seed.chambers.find((c) => c.id === DEMO_ALSHIFA_CHAMBER_ID)!;
  const session = seed.sessions.find((s) => s.chamberId === DEMO_ALSHIFA_CHAMBER_ID)!;

  return {
    chambers: seed.chambers,
    seedPatients: seed.patients.map((p) => ({ name: p.name, phone: p.phone })),
    queue: {
      doctorName: seed.doctors[0]!.name,
      specialty: seed.doctors[0]!.specialty,
      isDemo: true,
      sessions: [
        {
          sessionId: session.id,
          chamberId: alshifa.id,
          chamberName: alshifa.name,
          chamberArea: alshifa.area,
          date: session.date,
          startTime: session.startTime,
          endTime: session.endTime,
          status: session.status,
          delayMinutes: 20,
          currentSerial: 2,
          waitingSerials: [
            { serial: 3, status: 'arrived', isPriority: false },
            { serial: 5, status: 'booked', isPriority: false },
            { serial: 6, status: 'booked', isPriority: true },
          ],
          skippedSerials: [4],
        },
      ],
    },
  };
}

function buildDoctorDashboardFixtures(): {
  overview: DoctorOverviewData;
  todayWorkspace: TodayWorkspaceData;
} {
  const now = new Date('2026-12-24T12:00:00.000Z');
  const seed = createDemoSeedState(now);
  const doctor = seed.doctors[0]!;
  const alshifa = seed.chambers.find((c) => c.id === DEMO_ALSHIFA_CHAMBER_ID)!;
  const careplus = seed.chambers.find((c) => c.id === DEMO_CAREPLUS_CHAMBER_ID)!;
  const cumilla = seed.chambers.find((c) => c.id === DEMO_CUMILLA_CHAMBER_ID)!;
  const todaySession = seed.sessions.find(
    (s) => s.chamberId === DEMO_ALSHIFA_CHAMBER_ID,
  )!;
  const todayAppointments = seed.appointments.filter(
    (a) => a.sessionId === todaySession.id,
  );
  const patientMap = new Map(seed.patients.map((p) => [p.id, p]));

  const overview: DoctorOverviewData = {
    today: todaySession.date,
    doctor,
    totals: {
      totalPatients: seed.patients.length,
      todayAppointmentsCount: todayAppointments.length,
      todayDoneCount: todayAppointments.filter((a) => a.status === 'done').length,
      todayWaitingCount: todayAppointments.filter(
        (a) =>
          a.status === 'booked' ||
          a.status === 'arrived' ||
          a.status === 'in_consultation',
      ).length,
      todayRevenue: 1600,
      totalRevenue: 3600,
      pendingReportsCount: 1,
    },
    todaySessions: [
      {
        ...todaySession,
        chamberName: alshifa.name,
      },
    ],
    chambers: [
      {
        chamberId: alshifa.id,
        name: alshifa.name,
        area: alshifa.area,
        bookingMode: alshifa.bookingMode,
        todayBooked: 6,
        todayCapacity: 30,
        todayRevenue: 1600,
      },
      {
        chamberId: careplus.id,
        name: careplus.name,
        area: careplus.area,
        bookingMode: careplus.bookingMode,
        todayBooked: 0,
        todayCapacity: 10,
        todayRevenue: 0,
      },
      {
        chamberId: cumilla.id,
        name: cumilla.name,
        area: cumilla.area,
        bookingMode: cumilla.bookingMode,
        todayBooked: 0,
        todayCapacity: 0,
        todayRevenue: 0,
      },
    ],
    recentVisits: seed.visits.map((v) => ({
      ...v,
      patientName: patientMap.get(v.patientId)?.name ?? null,
      patientNo: patientMap.get(v.patientId)?.patientNo ?? null,
    })),
    recentReports: [],
    recentAuditLogs: [
      {
        id: 'aud-seed-1',
        doctorId: DEMO_DOCTOR_ID,
        actorId: 'assistant-alshifa',
        actorRole: 'assistant',
        action: 'payment_recorded',
        targetType: 'payment',
        targetId: 'pay-today-3',
        at: now.toISOString(),
      },
    ],
  };

  const todayWorkspace: TodayWorkspaceData = {
    date: todaySession.date,
    doctor: {
      id: doctor.id,
      name: doctor.name,
      lateSkipOffset: doctor.lateSkipOffset,
      assistantPermissions: doctor.assistantPermissions,
    },
    cashVisible: true,
    chambers: seed.chambers,
    sessions: [todaySession],
    upcomingOpenSessions: seed.sessions,
    activeSession: todaySession,
    activeChamber: alshifa,
    appointments: todayAppointments,
    canUndo: false,
  };

  return { overview, todayWorkspace };
}

describe('Task 9: Waiting-Room TV Queue Privacy & Doctor Dashboard', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('WaitingRoomQueueView renders currentSerial, waitingSerials, skippedSerials, chamber name, and delay notice while NEVER leaking patient names or phone numbers', () => {
    const { queue, seedPatients, chambers } = buildWaitingRoomFixture();

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <WaitingRoomQueueView
          initialData={queue}
          chambers={chambers}
          selectedChamberId={DEMO_ALSHIFA_CHAMBER_ID}
        />
      </AppProviders>,
    );

    expect(screen.getAllByText(/Al-Shifa Personal Chamber/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('tv-now-serving-serial').textContent).toContain('2');
    expect(screen.getByTestId('tv-waiting-serials').textContent).toContain('3');
    expect(screen.getByTestId('tv-waiting-serials').textContent).toContain('5');
    expect(screen.getByTestId('tv-waiting-serials').textContent).toContain('6');
    expect(screen.getByTestId('tv-skipped-serials').textContent).toContain('4');
    expect(screen.getByTestId('tv-delay-banner').textContent).toContain('20');
    expect(screen.getByText('DEMO')).toBeTruthy();

    // Strict privacy invariant: zero patient names or phone numbers anywhere in DOM
    const html = container.innerHTML;
    for (const patient of seedPatients) {
      expect(html).not.toContain(patient.name);
      expect(html).not.toContain(patient.phone);
    }
    // Also ensure no 11-digit 01XXXXXXXXX BD mobile number appears anywhere
    expect(container.textContent).not.toMatch(/01[3-9]\d{8}/);

    // Zero Coral CTA buttons on TV display
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);
  });

  it('DoctorDashboardView renders calm Ink Teal & White tabular metrics, chamber breakdown, flagged report visits, and private visit note form with ZERO Coral buttons', () => {
    const { overview, todayWorkspace } = buildDoctorDashboardFixtures();

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <DoctorDashboardView
          actor={DOCTOR_ACTOR}
          initialOverview={overview}
          initialWorkspace={todayWorkspace}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('kpi-today-appointments').textContent).toContain('6');
    expect(screen.getByTestId('kpi-today-done').textContent).toContain('1');
    expect(screen.getByTestId('kpi-today-waiting').textContent).toContain('4');
    expect(screen.getByTestId('kpi-today-revenue').textContent).toContain('1,600');

    // Tabular numeric styling present
    expect(screen.getByTestId('kpi-today-revenue').className).toContain('tabular-nums');

    // Multi-chamber breakdown
    const chamberComparison = screen.getByTestId('doctor-chamber-comparison');
    expect(chamberComparison.textContent).toContain('Al-Shifa Personal Chamber');
    expect(chamberComparison.textContent).toContain('CarePlus Diagnostic Centre');
    expect(chamberComparison.textContent).toContain('Cumilla Medical Camp');

    // Flagged report visit (Taslima Begum, serial #5, visitType report)
    const flaggedReports = screen.getByTestId('flagged-report-visits');
    expect(flaggedReports.textContent).toContain('Taslima Begum');
    expect(flaggedReports.textContent).toContain('#5');

    // Private visit note form present
    expect(screen.getByLabelText(/Private Clinical Note/i)).toBeTruthy();

    // ZERO Coral (--action) buttons anywhere on Doctor Dashboard
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);
  });

  it('submitting a private visit note calls POST /api/v1/panel/visits and preserves inputs on error', async () => {
    const { overview, todayWorkspace } = buildDoctorDashboardFixtures();

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        error: { message: 'Follow-up date must be YYYY-MM-DD.' },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <DoctorDashboardView
          actor={DOCTOR_ACTOR}
          initialOverview={overview}
          initialWorkspace={todayWorkspace}
        />
      </AppProviders>,
    );

    const appointmentSelect = screen.getByLabelText(
      /Patient Serial/i,
    ) as HTMLSelectElement;
    const noteInput = screen.getByLabelText(
      /Private Clinical Note/i,
    ) as HTMLTextAreaElement;
    const followUpInput = screen.getByLabelText(
      /Follow-up Date/i,
    ) as HTMLInputElement;

    fireEvent.change(appointmentSelect, { target: { value: 'apt-demo-5' } });
    fireEvent.change(noteInput, {
      target: { value: 'ECG shows normal sinus rhythm; lipid borderline.' },
    });
    fireEvent.change(followUpInput, { target: { value: '2027-01-07' } });

    fireEvent.click(screen.getByRole('button', { name: /Save Private Note/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/panel/visits',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedBody = JSON.parse(String(requestInit.body)) as {
      appointmentId: string;
      visitType: string;
      doctorNote: string;
      followUpDate: string;
    };
    expect(parsedBody).toEqual({
      appointmentId: 'apt-demo-5',
      visitType: 'report',
      doctorNote: 'ECG shows normal sinus rhythm; lipid borderline.',
      followUpDate: '2027-01-07',
    });

    // Error notice displayed AND all inputs preserved on error
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Follow-up date must be YYYY-MM-DD.',
      );
    });
    expect(appointmentSelect.value).toBe('apt-demo-5');
    expect(noteInput.value).toBe(
      'ECG shows normal sinus rhythm; lipid borderline.',
    );
    expect(followUpInput.value).toBe('2027-01-07');
  });

  it('WaitingRoomQueueView supports instant EN <-> বাংলা toggle while keeping patient PII out of the DOM', () => {
    const { queue, seedPatients, chambers } = buildWaitingRoomFixture();

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <WaitingRoomQueueView
          initialData={queue}
          chambers={chambers}
          selectedChamberId={DEMO_ALSHIFA_CHAMBER_ID}
        />
      </AppProviders>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Switch to Bangla/i }));

    expect(screen.getByTestId('tv-now-serving-serial').textContent).toContain('২');
    expect(screen.getByTestId('tv-delay-banner').textContent).toContain('২০');
    expect(
      screen.getAllByText(/আল-শিফা পার্সোনাল চেম্বার/i).length,
    ).toBeGreaterThanOrEqual(1);

    for (const patient of seedPatients) {
      expect(container.innerHTML).not.toContain(patient.name);
      expect(container.innerHTML).not.toContain(patient.phone);
    }
  });

  it('DoctorDashboardView blocks assistant actors with a calm notice linking back to /panel/today', () => {
    const { overview, todayWorkspace } = buildDoctorDashboardFixtures();
    const assistantActor: Actor = {
      accountId: 'assistant-alshifa',
      authUserId: 'assistant-alshifa',
      doctorId: DEMO_DOCTOR_ID,
      role: 'assistant',
      name: 'Karim Uddin (Al-Shifa Desk)',
      chamberIds: [DEMO_ALSHIFA_CHAMBER_ID],
    };

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <DoctorDashboardView
          actor={assistantActor}
          initialOverview={overview}
          initialWorkspace={todayWorkspace}
        />
      </AppProviders>,
    );

    expect(screen.getByText(/Doctor Access Required/i)).toBeTruthy();
    const backLink = screen.getByRole('link', { name: /Back to Today Queue/i });
    expect(backLink.getAttribute('href')).toBe('/panel/today');
    expect(container.textContent).not.toContain('Today\'s Revenue');
  });

  it('successfully saves a private visit note and refreshes dashboard data', async () => {
    const { overview, todayWorkspace } = buildDoctorDashboardFixtures();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ visit: { id: 'vis-new-1' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => overview,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => todayWorkspace,
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <DoctorDashboardView
          actor={DOCTOR_ACTOR}
          initialOverview={overview}
          initialWorkspace={todayWorkspace}
        />
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText(/Private Clinical Note/i), {
      target: { value: 'Prescribed beta-blocker and follow-up ECG.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Private Note/i }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain(
        'Private clinical visit note saved.',
      );
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/panel/visits',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('WaitingRoomQueueView renders StatusBadge components in waiting serial cards and refreshes on session.delayed, session.cancelled, and session.ended SSE events', async () => {
    const { queue, chambers } = buildWaitingRoomFixture();
    const listeners: Record<string, Array<() => void>> = {};
    const closeMock = vi.fn();

    class MockEventSource {
      constructor(public url: string) {}
      addEventListener(event: string, cb: () => void) {
        listeners[event] ??= [];
        listeners[event].push(cb);
      }
      onerror: (() => void) | null = null;
      close = closeMock;
    }

    const updatedQueue: WaitingRoomQueueData = {
      ...queue,
      sessions: [
        {
          ...queue.sessions[0]!,
          delayMinutes: 35,
        },
      ],
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => updatedQueue,
    });

    vi.stubGlobal('EventSource', MockEventSource);
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <WaitingRoomQueueView
          initialData={queue}
          chambers={chambers}
          selectedChamberId={DEMO_ALSHIFA_CHAMBER_ID}
        />
      </AppProviders>,
    );

    const waitingSection = screen.getByTestId('tv-waiting-serials');
    expect(
      waitingSection.querySelector('[data-status="arrived"]')?.textContent,
    ).toContain('Arrived');
    expect(
      waitingSection.querySelectorAll('[data-status="booked"]').length,
    ).toBe(2);

    // Emit session.delayed SSE event
    expect(listeners['session.delayed']?.length).toBeGreaterThanOrEqual(1);
    expect(listeners['session.cancelled']?.length).toBeGreaterThanOrEqual(1);
    expect(listeners['session.ended']?.length).toBeGreaterThanOrEqual(1);

    listeners['session.delayed']?.forEach((cb) => cb());

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/public/queue?chamberId=${DEMO_ALSHIFA_CHAMBER_ID}`,
        { cache: 'no-store' },
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId('tv-delay-banner').textContent).toContain('35');
    });

    vi.unstubAllGlobals();
  });

  it('DoctorDashboardView subscribes to session.delayed/cancelled/ended SSE events and keeps all 5 funnel bars scoped consistently to active workspace appointments', async () => {
    const { overview, todayWorkspace } = buildDoctorDashboardFixtures();
    // Simulate multi-session overview totals that differ from the single active session's appointments
    const multiSessionOverview: DoctorOverviewData = {
      ...overview,
      totals: {
        ...overview.totals,
        todayAppointmentsCount: 15,
        todayDoneCount: 9,
        todayWaitingCount: 6,
      },
    };

    const listeners: Record<string, Array<() => void>> = {};
    class MockEventSource {
      constructor(public url: string) {}
      addEventListener(event: string, cb: () => void) {
        listeners[event] ??= [];
        listeners[event].push(cb);
      }
      onerror: (() => void) | null = null;
      close = vi.fn();
    }

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/v1/panel/sessions/today')) {
        return {
          ok: true,
          status: 200,
          json: async () => todayWorkspace,
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => multiSessionOverview,
      };
    });

    vi.stubGlobal('EventSource', MockEventSource);
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <DoctorDashboardView
          actor={DOCTOR_ACTOR}
          initialOverview={multiSessionOverview}
          initialWorkspace={todayWorkspace}
        />
      </AppProviders>,
    );

    // Top KPIs show all-today totals, while all 5 funnel counts remain strictly scoped to active workspace (4 waiting, 1 done)
    expect(screen.getByTestId('kpi-today-waiting').textContent).toContain('6');
    expect(screen.getByTestId('kpi-today-done').textContent).toContain('9');
    expect(screen.getByTestId('funnel-count-booked').textContent).toBe('2');
    expect(screen.getByTestId('funnel-count-arrived').textContent).toBe('1');
    expect(screen.getByTestId('funnel-count-waiting').textContent).toBe('4');
    expect(screen.getByTestId('funnel-count-done').textContent).toBe('1');
    expect(screen.getByTestId('funnel-count-no-show').textContent).toBe('0');

    expect(listeners['session.delayed']?.length).toBeGreaterThanOrEqual(1);
    expect(listeners['session.cancelled']?.length).toBeGreaterThanOrEqual(1);
    expect(listeners['session.ended']?.length).toBeGreaterThanOrEqual(1);

    listeners['session.delayed']?.forEach((cb) => cb());

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/v1/panel/doctor/overview', {
        cache: 'no-store',
      });
      expect(fetchMock).toHaveBeenCalledWith('/api/v1/panel/sessions/today', {
        cache: 'no-store',
      });
    });

    vi.unstubAllGlobals();
  });

  it('DoctorAccessNotice translates cleanly when toggling EN <-> বাংলা inside PanelShell', () => {
    const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
    const assistantActor: Actor = {
      accountId: 'assistant-alshifa',
      authUserId: 'assistant-alshifa',
      doctorId: DEMO_DOCTOR_ID,
      role: 'assistant',
      name: 'Karim Uddin (Al-Shifa Desk)',
      chamberIds: [DEMO_ALSHIFA_CHAMBER_ID],
    };

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PanelShell actor={assistantActor} chambers={[seed.chambers[0]!]}>
          <DoctorAccessNotice />
        </PanelShell>
      </AppProviders>,
    );

    expect(screen.getByText(/Doctor Access Required \(403\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Switch to Bangla/i }));

    expect(
      screen.getByText(/শুধুমাত্র চিকিৎসকের জন্য সংরক্ষিত/i),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /আজকের কিউ বোর্ডে যান/i }).getAttribute('href'),
    ).toBe('/panel/today');
  });
});

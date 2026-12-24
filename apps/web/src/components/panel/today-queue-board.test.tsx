import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { AppProviders } from '@/components/providers/app-providers';
import type { Actor } from '@/server/adapters/types';
import {
  createDemoSeedState,
  DEMO_ALSHIFA_CHAMBER_ID,
  DEMO_CAREPLUS_CHAMBER_ID,
  DEMO_CUMILLA_CHAMBER_ID,
  DEMO_DOCTOR_ID,
} from '@/server/seed/demo-seed';
import { DEMO_ACCOUNTS } from '@/server/adapters/auth-adapter';
import { PanelLoginView } from './panel-login-view';
import { PanelShell } from './panel-shell';
import { TodayQueueBoard } from './today-queue-board';
import { EndSessionModal } from './end-session-modal';
import { WalkInModal } from './walk-in-modal';
import type { TodayWorkspaceData } from './types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/panel/today',
}));

function buildWorkspace(
  chamberId: string = DEMO_ALSHIFA_CHAMBER_ID,
  options?: { allBooked?: boolean },
): TodayWorkspaceData {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  const doctor = seed.doctors[0]!;
  const chamber = seed.chambers.find((c) => c.id === chamberId)!;
  const session =
    seed.sessions.find((s) => s.chamberId === chamberId) ?? {
      id: `sess-${chamberId}-today`,
      doctorId: DEMO_DOCTOR_ID,
      chamberId,
      date: '2026-12-24',
      startTime: '16:00',
      endTime: '19:00',
      onlineCapacity: chamber.bookingMode === 'quota' ? 10 : 20,
      walkInCapacity: chamber.bookingMode === 'quota' ? 0 : 10,
      capacity: chamber.bookingMode === 'quota' ? 10 : 30,
      onlineBooked: 2,
      walkInBooked: 0,
      booked: 2,
      lastSerial: 2,
      currentSerial: 0,
      delayMinutes: 0,
      status: 'open' as const,
      expectedCash: 1000,
    };

  const sessionApts = seed.appointments
    .filter((a) => a.sessionId === session.id)
    .map((a) =>
      options?.allBooked && (a.status === 'arrived' || a.status === 'in_consultation')
        ? { ...a, status: 'booked' as const }
        : a,
    );

  const appointments =
    sessionApts.length > 0
      ? sessionApts
      : [
          {
            id: 'apt-quota-1',
            doctorId: DEMO_DOCTOR_ID,
            chamberId,
            sessionId: session.id,
            patientId: 'pat-1',
            serial: 1,
            queueOrder: 100,
            trackingToken: 'TRK-QUOTA-1',
            source: 'online' as const,
            visitType: 'new' as const,
            status: 'booked' as const,
            patientSnapshot: {
              name: 'Samira Rahman',
              age: 34,
              gender: 'female' as const,
              phone: '01711112222',
            },
            feeExpected: 1000,
            feePaid: 0,
            privacyConsent: true,
            approvalStatus: 'approved' as const,
            createdAt: '2026-12-24T08:00:00.000Z',
            updatedAt: '2026-12-24T08:00:00.000Z',
          },
        ];

  const upcomingOpenSessions = seed.sessions.filter(
    (s) => s.chamberId === chamberId && s.id !== session.id && s.status === 'open',
  );

  return {
    date: session.date,
    doctor: {
      id: doctor.id,
      name: doctor.name,
      lateSkipOffset: doctor.lateSkipOffset,
      assistantPermissions: doctor.assistantPermissions,
    },
    cashVisible: true,
    chambers: seed.chambers,
    sessions: [session],
    upcomingOpenSessions,
    activeSession: session,
    activeChamber: chamber,
    appointments,
    canUndo: true,
  };
}

const ALSHIFA_ASSISTANT: Actor = {
  accountId: 'assistant-alshifa',
  authUserId: 'assistant-alshifa',
  doctorId: DEMO_DOCTOR_ID,
  role: 'assistant',
  name: 'Karim Uddin (Al-Shifa Desk)',
  chamberIds: [DEMO_ALSHIFA_CHAMBER_ID],
};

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

describe('TodayQueueBoard & PanelShell', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Next as the sole bg-[var(--action)] button on the entire board', () => {
    const workspace = buildWorkspace(DEMO_ALSHIFA_CHAMBER_ID);
    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <TodayQueueBoard initialWorkspace={workspace} actor={ALSHIFA_ASSISTANT} />
      </AppProviders>,
    );

    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );

    expect(coralElements).toHaveLength(1);
    expect(coralElements[0]?.tagName).toBe('BUTTON');
    expect(coralElements[0]?.textContent).toMatch(/Next/i);

    // Other primary/secondary controls must NOT use Coral
    const walkInBtn = screen.getByRole('button', { name: /Walk-in \/ Phone/i });
    expect(walkInBtn.className).not.toContain('bg-[var(--action)]');
    const endBtn = screen.getByRole('button', { name: /End Session/i });
    expect(endBtn.className).not.toContain('bg-[var(--action)]');
  });

  it('renders separate Online and Walk-in quota meters on full chambers and hides Walk-in / Phone button on quota chambers with external walk-in note', () => {
    const fullWorkspace = buildWorkspace(DEMO_ALSHIFA_CHAMBER_ID);
    const { rerender } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <TodayQueueBoard initialWorkspace={fullWorkspace} actor={ALSHIFA_ASSISTANT} />
      </AppProviders>,
    );

    expect(screen.getByTestId('quota-online-meter')).toBeTruthy();
    expect(screen.getByTestId('quota-walkin-meter')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Walk-in \/ Phone/i })).toBeTruthy();

    const quotaWorkspace = buildWorkspace(DEMO_CAREPLUS_CHAMBER_ID);
    rerender(
      <AppProviders initialLocale="en" initialTheme="teal">
        <TodayQueueBoard initialWorkspace={quotaWorkspace} actor={DOCTOR_ACTOR} />
      </AppProviders>,
    );

    expect(screen.getByTestId('quota-online-meter')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Walk-in \/ Phone/i })).toBeNull();
    expect(
      screen.getByText(/runs its own walk-in desk/i),
    ).toBeTruthy();
  });

  it('catches 409 NO_ARRIVED_PATIENTS on Next click and displays confirmation prompt to call a booked patient with callBookedAnyway: true', async () => {
    const workspace = buildWorkspace(DEMO_ALSHIFA_CHAMBER_ID, { allBooked: true });
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    // First POST /next returns 409 NO_ARRIVED_PATIENTS
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'NO_ARRIVED_PATIENTS',
            message:
              'No arrived patients are waiting. Confirm to call a booked patient instead.',
            details: { bookedCount: 2, nextBookedSerial: 1 },
          },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    // Second POST /next with callBookedAnyway: true succeeds
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          completed: null,
          called: { ...workspace.appointments[0]!, status: 'in_consultation' },
          session: { ...workspace.activeSession!, currentSerial: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    // Subsequent GET /sessions/today refresh
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(workspace), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <TodayQueueBoard initialWorkspace={workspace} actor={ALSHIFA_ASSISTANT} />
      </AppProviders>,
    );

    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/No arrived patients are waiting/i),
      ).toBeTruthy();
    });

    const confirmBtn = screen.getByRole('button', {
      name: /Call Booked Patient/i,
    });
    expect(confirmBtn.className).not.toContain('bg-[var(--action)]');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/panel/sessions/${workspace.activeSession!.id}/next`,
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ callBookedAnyway: true }),
        }),
      );
    });
  });

  it('scopes PanelShell chambers to actor.chamberIds and shows Doctor Dashboard nav link only to doctor', () => {
    const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));

    const { rerender } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PanelShell
          actor={ALSHIFA_ASSISTANT}
          chambers={seed.chambers}
          selectedChamberId={DEMO_ALSHIFA_CHAMBER_ID}
        >
          <div>Content</div>
        </PanelShell>
      </AppProviders>,
    );

    expect(screen.getByText(/Al-Shifa Personal Chamber/i)).toBeTruthy();
    expect(screen.queryByText(/CarePlus Diagnostic Centre/i)).toBeNull();
    expect(screen.queryByText(/Cumilla Medical Camp/i)).toBeNull();
    expect(
      screen.queryByRole('link', { name: /Doctor Dashboard/i }),
    ).toBeNull();

    rerender(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PanelShell
          actor={DOCTOR_ACTOR}
          chambers={seed.chambers}
          selectedChamberId={DEMO_ALSHIFA_CHAMBER_ID}
        >
          <div>Content</div>
        </PanelShell>
      </AppProviders>,
    );

    expect(screen.getByText(/Al-Shifa Personal Chamber/i)).toBeTruthy();
    expect(screen.getByText(/CarePlus Diagnostic Centre/i)).toBeTruthy();
    expect(screen.getByText(/Cumilla Medical Camp/i)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /Doctor Dashboard/i }),
    ).toBeTruthy();
  });

  it('calculates live cashVariance in EndSessionModal and requires settlements for all unsettled appointments', async () => {
    const workspace = buildWorkspace(DEMO_ALSHIFA_CHAMBER_ID);
    const unsettled = workspace.appointments.filter((a) =>
      ['booked', 'arrived', 'in_consultation', 'skipped'].includes(a.status),
    );
    expect(unsettled.length).toBeGreaterThan(0);

    const onClose = vi.fn();
    const onEnded = vi.fn();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          session: { ...workspace.activeSession!, status: 'ended' },
          settledCount: unsettled.length,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <EndSessionModal
          isOpen={true}
          session={workspace.activeSession!}
          appointments={workspace.appointments}
          upcomingOpenSessions={workspace.upcomingOpenSessions}
          cashVisible={true}
          onClose={onClose}
          onEnded={onEnded}
        />
      </AppProviders>,
    );

    const countedInput = screen.getByLabelText(/Counted Cash/i);
    fireEvent.change(countedInput, { target: { value: '1500' } });

    const expectedCash = workspace.activeSession!.expectedCash ?? 0;
    const expectedVariance = 1500 - expectedCash;
    expect(screen.getByTestId('cash-variance-value').textContent).toContain(
      String(Math.abs(expectedVariance)),
    );

    // Submit without selecting settlements -> blocked with error
    fireEvent.click(screen.getByRole('button', { name: /Confirm End Session/i }));
    expect(
      screen.getByText(/select an action for every remaining patient/i),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    // Select 'no_show' for each unsettled appointment
    const selects = screen.getAllByRole('combobox');
    for (const select of selects) {
      fireEvent.change(select, { target: { value: 'no_show' } });
    }

    fireEvent.click(screen.getByRole('button', { name: /Confirm End Session/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/panel/sessions/${workspace.activeSession!.id}/end`,
        expect.objectContaining({ method: 'POST' }),
      );
      expect(onEnded).toHaveBeenCalled();
    });
  });

  it('sends { action: "priority", reason } matching server schema when marking urgent priority', async () => {
    const workspace = buildWorkspace(DEMO_ALSHIFA_CHAMBER_ID);
    const targetApt = workspace.appointments.find(
      (a) => a.status === 'booked' || a.status === 'arrived',
    )!;
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ appointment: targetApt }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(workspace), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <TodayQueueBoard initialWorkspace={workspace} actor={ALSHIFA_ASSISTANT} />
      </AppProviders>,
    );

    const urgentButtons = screen.getAllByRole('button', { name: /^Urgent$/i });
    fireEvent.click(urgentButtons[0]!);

    const reasonInput = screen.getByLabelText(/Priority Reason/i);
    fireEvent.change(reasonInput, { target: { value: 'Chest discomfort' } });
    fireEvent.click(screen.getByRole('button', { name: /Move to Front/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/panel/appointments/'),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({
            action: 'priority',
            reason: 'Chest discomfort',
          }),
        }),
      );
    });
  });

  it('preserves WalkInModal form inputs when server returns an error', async () => {
    const workspace = buildWorkspace(DEMO_ALSHIFA_CHAMBER_ID);
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'WALKIN_QUOTA_FULL',
            message: 'Walk-in quota for this session is full.',
          },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <WalkInModal
          isOpen={true}
          session={workspace.activeSession!}
          chamber={workspace.activeChamber!}
          cashVisible={true}
          onClose={vi.fn()}
          onCreated={vi.fn()}
        />
      </AppProviders>,
    );

    const nameInput = screen.getByLabelText(/Patient Full Name/i) as HTMLInputElement;
    const phoneInput = screen.getByLabelText(/Mobile Number/i) as HTMLInputElement;
    const ageInput = screen.getByLabelText(/Age/i) as HTMLInputElement;

    fireEvent.change(nameInput, { target: { value: 'Tariqul Islam' } });
    fireEvent.change(phoneInput, { target: { value: '01755667788' } });
    fireEvent.change(ageInput, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: /Issue Serial/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Walk-in quota for this session is full/i),
      ).toBeTruthy();
    });

    expect(nameInput.value).toBe('Tariqul Islam');
    expect(phoneInput.value).toBe('01755667788');
    expect(ageInput.value).toBe('45');
  });

  it('renders 3 one-click demo role cards on PanelLoginView without any Coral buttons', async () => {
    const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ authenticated: true, actor: ALSHIFA_ASSISTANT }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PanelLoginView
          accounts={Object.values(DEMO_ACCOUNTS)}
          chambers={seed.chambers}
          currentActor={null}
        />
      </AppProviders>,
    );

    expect(screen.getByText(/Doctor \(All Chambers\)/i)).toBeTruthy();
    expect(screen.getByText(/Assistant — Al-Shifa Chamber/i)).toBeTruthy();
    expect(screen.getByText(/Assistant — CarePlus Diagnostic/i)).toBeTruthy();

    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);

    const signInBtns = screen.getAllByRole('button', {
      name: /Sign In as Role/i,
    });
    expect(signInBtns).toHaveLength(3);
    fireEvent.click(signInBtns[1]!);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/panel/auth/login',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ accountId: 'assistant-alshifa' }),
        }),
      );
    });
  });

  it('renders info_only or sessionless chamber guidance instead of "No Chambers Assigned" when activeSession/activeChamber is null', () => {
    const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
    const cumillaChamber = seed.chambers.find(
      (c) => c.id === DEMO_CUMILLA_CHAMBER_ID,
    )!;
    const doctor = seed.doctors[0]!;

    const sessionlessWorkspace: TodayWorkspaceData = {
      date: '2026-12-24',
      doctor: {
        id: doctor.id,
        name: doctor.name,
        lateSkipOffset: doctor.lateSkipOffset,
        assistantPermissions: doctor.assistantPermissions,
      },
      cashVisible: true,
      chambers: seed.chambers,
      sessions: [],
      upcomingOpenSessions: [],
      activeSession: null,
      activeChamber: null,
      appointments: [],
      canUndo: false,
    };

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <TodayQueueBoard
          initialWorkspace={sessionlessWorkspace}
          actor={DOCTOR_ACTOR}
          selectedChamberId={cumillaChamber.id}
        />
      </AppProviders>,
    );

    expect(screen.queryByText(/No Chambers Assigned/i)).toBeNull();
    expect(screen.getByText(cumillaChamber.name.en)).toBeTruthy();
    expect(
      screen.getByText(/Info Only and does not run a live serial queue/i),
    ).toBeTruthy();
  });

  it('resets WalkInModal inputs after a successful 201 registration', async () => {
    const workspace = buildWorkspace(DEMO_ALSHIFA_CHAMBER_ID);
    const onCreated = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ appointment: { id: 'apt-new', serial: 9 } }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <WalkInModal
          isOpen={true}
          session={workspace.activeSession!}
          chamber={workspace.activeChamber!}
          cashVisible={true}
          onClose={vi.fn()}
          onCreated={onCreated}
        />
      </AppProviders>,
    );

    const nameInput = screen.getByLabelText(/Patient Full Name/i) as HTMLInputElement;
    const phoneInput = screen.getByLabelText(/Mobile Number/i) as HTMLInputElement;
    const ageInput = screen.getByLabelText(/Age/i) as HTMLInputElement;
    const complaintInput = screen.getByLabelText(/Chief Complaint/i) as HTMLInputElement;

    fireEvent.change(nameInput, { target: { value: 'Nadia Karim' } });
    fireEvent.change(phoneInput, { target: { value: '01722334455' } });
    fireEvent.change(ageInput, { target: { value: '29' } });
    fireEvent.change(complaintInput, { target: { value: 'Migraine' } });
    fireEvent.click(screen.getByRole('button', { name: /Issue Serial/i }));

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledTimes(1);
    });

    expect(nameInput.value).toBe('');
    expect(phoneInput.value).toBe('');
    expect(ageInput.value).toBe('');
    expect(complaintInput.value).toBe('');
  });

  it('resets EndSessionModal settlements and closing notes when session.id changes or after ending', async () => {
    const workspace = buildWorkspace(DEMO_ALSHIFA_CHAMBER_ID);
    const unsettled = workspace.appointments.filter((a) =>
      ['booked', 'arrived', 'in_consultation', 'skipped'].includes(a.status),
    );
    const onEnded = vi.fn();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          session: { ...workspace.activeSession!, status: 'ended' },
          settledCount: unsettled.length,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const { rerender } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <EndSessionModal
          isOpen={true}
          session={workspace.activeSession!}
          appointments={workspace.appointments}
          upcomingOpenSessions={workspace.upcomingOpenSessions}
          cashVisible={true}
          onClose={vi.fn()}
          onEnded={onEnded}
        />
      </AppProviders>,
    );

    const notesInput = screen.getByLabelText(/Closing Notes/i) as HTMLTextAreaElement;
    fireEvent.change(notesInput, { target: { value: 'Drawer balanced with petty cash' } });

    const selects = screen.getAllByRole('combobox') as HTMLSelectElement[];
    for (const select of selects) {
      fireEvent.change(select, { target: { value: 'no_show' } });
    }

    // Switch to a different session -> settlements & notes must reset
    const nextSession = {
      ...workspace.activeSession!,
      id: 'sess-other-2',
    };
    rerender(
      <AppProviders initialLocale="en" initialTheme="teal">
        <EndSessionModal
          isOpen={true}
          session={nextSession}
          appointments={workspace.appointments}
          upcomingOpenSessions={workspace.upcomingOpenSessions}
          cashVisible={true}
          onClose={vi.fn()}
          onEnded={onEnded}
        />
      </AppProviders>,
    );

    expect((screen.getByLabelText(/Closing Notes/i) as HTMLTextAreaElement).value).toBe('');
    for (const select of screen.getAllByRole('combobox') as HTMLSelectElement[]) {
      expect(select.value).toBe('');
    }

    // Now fill again and submit, verifying notes are sent and reset after onEnded
    fireEvent.change(screen.getByLabelText(/Closing Notes/i), {
      target: { value: 'Verified handoff' },
    });
    for (const select of screen.getAllByRole('combobox') as HTMLSelectElement[]) {
      fireEvent.change(select, { target: { value: 'no_show' } });
    }
    fireEvent.click(screen.getByRole('button', { name: /Confirm End Session/i }));

    await waitFor(() => {
      expect(onEnded).toHaveBeenCalledTimes(1);
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/panel/sessions/${nextSession.id}/end`,
      expect.objectContaining({
        body: expect.stringContaining('"notes":"Verified handoff"'),
      }),
    );
    expect((screen.getByLabelText(/Closing Notes/i) as HTMLTextAreaElement).value).toBe('');
  });
});

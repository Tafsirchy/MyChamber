import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { AppProviders } from '@/components/providers/app-providers';
import { TodayQueueBoard } from '@/components/panel/today-queue-board';
import type { TodayWorkspaceData } from '@/components/panel/types';
import type { Actor } from '@/server/adapters/types';
import {
  DEMO_ALSHIFA_CHAMBER_ID,
  DEMO_DOCTOR_ID,
  createDemoSeedState,
} from '@/server/seed/demo-seed';
import type { DoorChamberInfo } from '@/server/services/reminder-service';
import { DoorCheckinView } from './door-checkin-view';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/door/al-shifa-dhanmondi',
}));

function buildDoorInfo(): DoorChamberInfo {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  const doctor = seed.doctors[0]!;
  const chamber = seed.chambers.find((c) => c.id === DEMO_ALSHIFA_CHAMBER_ID)!;
  const session = seed.sessions.find((s) => s.chamberId === chamber.id)!;

  return {
    doctor: {
      id: doctor.id,
      slug: doctor.slug,
      name: doctor.name,
      degrees: doctor.degrees,
      specialty: doctor.specialty,
      bmdcNo: doctor.bmdcNo,
      isDemo: doctor.isDemo,
      phone: doctor.phone,
    },
    chamber,
    session,
    pendingCount: 1,
    walkInRemaining: 7,
  };
}

describe('DoorCheckinView & TodayQueueBoard Door/Reminders UI (Task 13)', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses Warm Coral ONLY on the single Request Walk-In Serial button, requires guardian consent for age < 18, and preserves inputs on error', async () => {
    const info = buildDoorInfo();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'NO_OPEN_SESSION',
            message: 'Chamber desk is temporarily paused.',
          },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <DoorCheckinView
          chamberSlug="al-shifa-dhanmondi"
          initialInfo={info}
        />
      </AppProviders>,
    );

    // Coral restraint: exactly 1 element uses bg-[var(--action)] and it is the submit CTA
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(1);
    expect(coralElements[0]?.tagName).toBe('BUTTON');
    expect(coralElements[0]?.textContent).toMatch(/Request Walk-In Serial/i);

    const nameInput = screen.getByLabelText(/Patient Full Name/i) as HTMLInputElement;
    const ageInput = screen.getByLabelText(/Age/i) as HTMLInputElement;
    const phoneInput = screen.getByLabelText(/Mobile Number/i) as HTMLInputElement;

    fireEvent.change(nameInput, { target: { value: 'Ayan Karim' } });
    fireEvent.change(ageInput, { target: { value: '12' } });
    fireEvent.change(phoneInput, { target: { value: '01755667788' } });

    // Guardian consent checkbox appears for age < 18
    const guardianCheckbox = screen.getByLabelText(/Guardian Consent/i);
    const privacyCheckbox = screen.getByLabelText(/I consent to storing/i);
    fireEvent.click(privacyCheckbox);

    // Submitting without guardian consent fails client validation without calling fetch
    fireEvent.click(
      screen.getByRole('button', { name: /Request Walk-In Serial/i }),
    );
    expect(screen.getByText(/Guardian consent is required/i)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    // Check guardian consent and submit -> server returns 409 error -> inputs preserved
    fireEvent.click(guardianCheckbox);
    fireEvent.click(
      screen.getByRole('button', { name: /Request Walk-In Serial/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Chamber desk is temporarily paused/i),
      ).toBeTruthy();
    });

    expect(nameInput.value).toBe('Ayan Karim');
    expect(ageInput.value).toBe('12');
    expect(phoneInput.value).toBe('01755667788');
  });

  it('keeps Next as the SOLE Coral button on TodayQueueBoard even with pending Door QR Approval Strip and open Reminders & SMS drawer', async () => {
    const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
    const doctor = seed.doctors[0]!;
    const chamber = seed.chambers.find(
      (c) => c.id === DEMO_ALSHIFA_CHAMBER_ID,
    )!;
    const session = seed.sessions.find((s) => s.chamberId === chamber.id)!;

    const workspace: TodayWorkspaceData = {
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
      upcomingOpenSessions: [],
      activeSession: session,
      activeChamber: chamber,
      appointments: seed.appointments.filter((a) => a.sessionId === session.id),
      pendingDoorRequests: seed.doorRequests,
      canUndo: true,
    };

    const actor: Actor = {
      accountId: 'assistant-alshifa',
      authUserId: 'assistant-alshifa',
      doctorId: DEMO_DOCTOR_ID,
      role: 'assistant',
      name: 'Karim Uddin (Al-Shifa Desk)',
      chamberIds: [DEMO_ALSHIFA_CHAMBER_ID],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          notifications: seed.notifications,
          summary: {
            total: seed.notifications.length,
            sameDayReminders: 0,
            followUpReminders: 0,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <TodayQueueBoard initialWorkspace={workspace} actor={actor} />
      </AppProviders>,
    );

    // Door QR Approval Strip is visible with seeded pending walk-in request
    expect(screen.getByTestId('door-qr-approval-strip')).toBeTruthy();
    expect(screen.getByText('Farhana Akter')).toBeTruthy();

    // Open Reminders & SMS drawer
    fireEvent.click(screen.getByRole('button', { name: /Reminders & SMS/i }));
    await waitFor(() => {
      expect(screen.getByText(/Reminders & SMS Outbox/i)).toBeTruthy();
    });

    // Next MUST STILL be the SOLE bg-[var(--action)] element on the entire board!
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(1);
    expect(coralElements[0]?.tagName).toBe('BUTTON');
    expect(coralElements[0]?.textContent).toMatch(/Next/i);

    expect(
      screen.getByRole('button', { name: /^Approve$/i }).className,
    ).not.toContain('bg-[var(--action)]');
    expect(
      screen.getByRole('button', { name: /^Reject$/i }).className,
    ).not.toContain('bg-[var(--action)]');
    expect(
      screen.getByRole('button', { name: /Process Due Reminders/i }).className,
    ).not.toContain('bg-[var(--action)]');
  });
});

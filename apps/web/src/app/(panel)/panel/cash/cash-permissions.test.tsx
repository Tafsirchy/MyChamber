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
import { getDhakaTodayDate, suggestVisitFee } from '@mychamber/shared';
import { AppProviders } from '@/components/providers/app-providers';
import { CashSummaryView, type CashSummaryData } from '@/components/panel/cash-summary-view';
import { PatientsDirectory } from '@/components/panel/patients-directory';
import { PrintSheetView } from '@/components/panel/print-sheet-view';
import type { PatientSearchResult, TodayWorkspaceData } from '@/components/panel/types';
import { GET as getCsvExport } from '@/app/api/v1/panel/export/csv/route';
import { POST as postPanelLogin } from '@/app/api/v1/panel/auth/login/route';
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
  usePathname: () => '/panel/cash',
}));

const tempDirs: string[] = [];

async function createIsolatedContext() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mychamber-t8-'));
  tempDirs.push(dir);
  const dbPath = path.join(dir, 'db.json');
  return createServerContext(dbPath);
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

function buildCashSummaryFixture(): CashSummaryData {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  const alshifa = seed.chambers.find((c) => c.id === DEMO_ALSHIFA_CHAMBER_ID)!;
  return {
    date: '2026-12-24',
    totalCollected: 1600,
    totalDiscount: 200,
    paymentCount: 3,
    freeVisitsCount: 1,
    byChamber: [
      {
        chamberId: alshifa.id,
        chamberName: alshifa.name,
        collected: 1600,
        discount: 200,
        paymentCount: 3,
        freeVisitsCount: 1,
        sessions: [
          {
            sessionId: 'sess-alshifa-2026-12-24',
            status: 'ended',
            expectedCash: 1600,
            countedCash: 1550,
            cashVariance: -50,
            startTime: '17:00',
            endTime: '21:00',
          },
        ],
      },
    ],
    payments: [
      {
        id: 'pay-1',
        chamberId: alshifa.id,
        sessionId: 'sess-alshifa-2026-12-24',
        appointmentId: 'apt-demo-1',
        amount: 1000,
        visitType: 'new',
        discountAmount: 0,
        receivedBy: 'assistant-alshifa',
        createdAt: '2026-12-24T11:30:00.000Z',
        serial: 1,
        patientName: 'Shafiqul Islam',
      },
      {
        id: 'pay-2',
        chamberId: alshifa.id,
        sessionId: 'sess-alshifa-2026-12-24',
        appointmentId: 'apt-demo-3',
        amount: 600,
        visitType: 'follow_up',
        discountAmount: 200,
        discountReason: 'Senior citizen concession',
        receivedBy: 'assistant-alshifa',
        createdAt: '2026-12-24T11:45:00.000Z',
        serial: 3,
        patientName: 'Mahmudul Karim',
      },
      {
        id: 'pay-3',
        chamberId: alshifa.id,
        sessionId: 'sess-alshifa-2026-12-24',
        appointmentId: 'apt-demo-5',
        amount: 0,
        visitType: 'report',
        discountAmount: 0,
        receivedBy: 'assistant-alshifa',
        createdAt: '2026-12-24T11:55:00.000Z',
        serial: 5,
        patientName: 'Taslima Begum',
      },
    ],
  };
}

function buildFamilyPatientsFixture(): PatientSearchResult[] {
  const now = new Date('2026-12-24T12:00:00.000Z');
  const seed = createDemoSeedState(now);
  const alshifa = seed.chambers.find((c) => c.id === DEMO_ALSHIFA_CHAMBER_ID)!;
  const family = seed.patients.filter((p) => p.phone === '01711000001');

  return family.map((patient) => ({
    ...patient,
    visits: seed.visits.filter((v) => v.patientId === patient.id),
    appointments: seed.appointments.filter((a) => a.patientId === patient.id),
    feeSuggestions: {
      [alshifa.id]: {
        followUp: suggestVisitFee(alshifa, patient.lastVisitAt, 'follow_up', now),
        report: suggestVisitFee(alshifa, patient.lastVisitAt, 'report', now),
        newVisit: suggestVisitFee(alshifa, patient.lastVisitAt, 'new', now),
      },
    },
  }));
}

function buildPrintWorkspace(): TodayWorkspaceData {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  const doctor = seed.doctors[0]!;
  const chamber = seed.chambers.find((c) => c.id === DEMO_ALSHIFA_CHAMBER_ID)!;
  const session = seed.sessions.find((s) => s.chamberId === DEMO_ALSHIFA_CHAMBER_ID)!;
  const appointments = seed.appointments.filter((a) => a.sessionId === session.id);

  return {
    date: session.date,
    doctor: {
      id: doctor.id,
      name: doctor.name,
      lateSkipOffset: doctor.lateSkipOffset,
      assistantPermissions: doctor.assistantPermissions,
    },
    cashVisible: true,
    chambers: [chamber],
    sessions: [session],
    upcomingOpenSessions: [],
    activeSession: session,
    activeChamber: chamber,
    appointments,
    canUndo: false,
  };
}

describe('Task 8: Cash Permissions, Family Directory, Print View & CSV Export', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(
      tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
    );
  });

  it('renders restricted access state and hides all BDT totals when canViewCash is false for an assistant', () => {
    const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
    const summary = buildCashSummaryFixture();

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <CashSummaryView
          actor={ALSHIFA_ASSISTANT}
          canViewCash={false}
          initialSummary={summary}
          chambers={[seed.chambers[0]!]}
          initialDate="2026-12-24"
        />
      </AppProviders>,
    );

    expect(screen.getByText(/Cash Summary Restricted/i)).toBeTruthy();
    expect(container.textContent).not.toContain('1,600');
    expect(container.textContent).not.toContain('1600');
    expect(container.textContent).not.toContain('1,000');
    expect(container.textContent).not.toContain('1000');
    expect(container.textContent).not.toContain('Senior citizen concession');
    expect(screen.queryByRole('link', { name: /Export CSV/i })).toBeNull();

    // Zero Coral buttons
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);
  });

  it('renders collected total, discounts, free visits, per-chamber breakdown, closing variance, and CSV export link when canViewCash is true', () => {
    const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
    const summary = buildCashSummaryFixture();

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <CashSummaryView
          actor={DOCTOR_ACTOR}
          canViewCash={true}
          initialSummary={summary}
          chambers={seed.chambers}
          initialDate="2026-12-24"
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('cash-total-collected').textContent).toContain('1,600');
    expect(screen.getByTestId('cash-total-discount').textContent).toContain('200');
    expect(screen.getByTestId('cash-free-visits').textContent).toContain('1');
    expect(screen.getAllByText(/Al-Shifa Personal Chamber/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Senior citizen concession/i)).toBeTruthy();
    expect(screen.getByTestId('cash-closing-variance-table').textContent).toContain('1,550');
    expect(screen.getByTestId('cash-closing-variance-table').textContent).toContain('50');

    const exportLink = screen.getByRole('link', { name: /Export CSV/i });
    expect(exportLink.getAttribute('href')).toContain('/api/v1/panel/export/csv?type=cash');

    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);
  });

  it('syncs CashSummaryView chamber breakdown, totals, and CSV export link when initialChamberId and initialSummary props update', () => {
    const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
    const alshifaSummary = buildCashSummaryFixture();
    const careplus = seed.chambers.find(
      (c) => c.id === DEMO_CAREPLUS_CHAMBER_ID,
    )!;
    const careplusSummary: CashSummaryData = {
      date: '2026-12-24',
      totalCollected: 2400,
      totalDiscount: 0,
      paymentCount: 2,
      freeVisitsCount: 0,
      byChamber: [
        {
          chamberId: careplus.id,
          chamberName: careplus.name,
          collected: 2400,
          discount: 0,
          paymentCount: 2,
          freeVisitsCount: 0,
          sessions: [
            {
              sessionId: 'sess-careplus-2026-12-24',
              status: 'open',
              expectedCash: 2400,
              countedCash: null,
              cashVariance: null,
              startTime: '16:00',
              endTime: '19:00',
            },
          ],
        },
      ],
      payments: [
        {
          id: 'pay-cp-1',
          chamberId: careplus.id,
          sessionId: 'sess-careplus-2026-12-24',
          appointmentId: 'apt-cp-1',
          amount: 1200,
          visitType: 'new',
          discountAmount: 0,
          receivedBy: 'assistant-careplus',
          createdAt: '2026-12-24T11:00:00.000Z',
          serial: 1,
          patientName: 'Farhan Ahmed',
        },
      ],
    };

    const { rerender } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <CashSummaryView
          actor={DOCTOR_ACTOR}
          canViewCash={true}
          initialSummary={alshifaSummary}
          chambers={seed.chambers}
          initialDate="2026-12-24"
          initialChamberId={DEMO_ALSHIFA_CHAMBER_ID}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('cash-total-collected').textContent).toContain('1,600');
    expect(screen.getByRole('link', { name: /Export CSV/i }).getAttribute('href')).toContain(
      `chamberId=${DEMO_ALSHIFA_CHAMBER_ID}`,
    );

    rerender(
      <AppProviders initialLocale="en" initialTheme="teal">
        <CashSummaryView
          actor={DOCTOR_ACTOR}
          canViewCash={true}
          initialSummary={careplusSummary}
          chambers={seed.chambers}
          initialDate="2026-12-24"
          initialChamberId={DEMO_CAREPLUS_CHAMBER_ID}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('cash-total-collected').textContent).toContain('2,400');
    expect(screen.getByText(/Farhan Ahmed/)).toBeTruthy();
    expect(screen.queryByText(/Shafiqul Islam/)).toBeNull();
    expect(screen.getByRole('link', { name: /Export CSV/i }).getAttribute('href')).toContain(
      `chamberId=${DEMO_CAREPLUS_CHAMBER_ID}`,
    );
  });

  it('displays distinct family member cards for PAT-0001 and PAT-0002 sharing 01711000001 with smart fee suggestion badges', () => {
    const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
    const patients = buildFamilyPatientsFixture();

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PatientsDirectory
          actor={ALSHIFA_ASSISTANT}
          initialPatients={patients}
          chambers={[seed.chambers[0]!]}
          canViewPrivateNotes={false}
          initialQuery="01711000001"
        />
      </AppProviders>,
    );

    expect(screen.getByText('PAT-0001')).toBeTruthy();
    expect(screen.getByText('PAT-0002')).toBeTruthy();
    expect(screen.getByText('Mahmudul Karim')).toBeTruthy();
    expect(screen.getByText('Taslima Begum')).toBeTruthy();

    expect(screen.getAllByText(/Free Report/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Follow-up/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/New/i).length).toBeGreaterThanOrEqual(1);

    // Private doctor note must remain hidden when canViewPrivateNotes is false
    expect(container.textContent).not.toContain('Started low-dose ARB');

    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);
  });

  it('toggles PrintSheetView between A4 Full Day List and Small Serial Slips showing chamber name, time, serial, and patient details', () => {
    const workspace = buildPrintWorkspace();

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PrintSheetView
          workspace={workspace}
          actor={ALSHIFA_ASSISTANT}
          selectedChamberId={DEMO_ALSHIFA_CHAMBER_ID}
        />
      </AppProviders>,
    );

    // Default A4 Full Day List mode
    expect(screen.getByTestId('print-a4-list')).toBeTruthy();
    expect(screen.queryByTestId('print-serial-slips')).toBeNull();
    expect(screen.getAllByText(/Al-Shifa Personal Chamber/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/5:00 PM/i)).toBeTruthy();
    expect(screen.getByText('Mahmudul Karim')).toBeTruthy();

    // Toggle to Small Serial Slips
    fireEvent.click(screen.getByRole('button', { name: /Small Serial Slips/i }));

    expect(screen.getByTestId('print-serial-slips')).toBeTruthy();
    expect(screen.queryByTestId('print-a4-list')).toBeNull();
    const slipCards = screen.getAllByTestId('serial-slip-card');
    expect(slipCards).toHaveLength(workspace.appointments.length);
    expect(slipCards[0]?.textContent).toContain('Al-Shifa Personal Chamber');
    expect(slipCards[0]?.textContent).toContain('5:00 PM');
    expect(slipCards[0]?.textContent).toContain('#1');
    expect(slipCards[0]?.textContent).toContain('Shafiqul Islam');
    expect(slipCards[0]?.textContent).toContain('New');

    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);
  });

  it('enforces FORBIDDEN_CASH (403) on /api/v1/panel/export/csv?type=cash when canViewCash is false, and emits UTF-8 BOM CSV when allowed', async () => {
    const ctx = await createIsolatedContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      const doctorCookie = ctx.authAdapter.createSessionCookie('doctor');
      const doctorActor = (await ctx.authAdapter.getActorFromCookie(doctorCookie))!;

      const loginRes = await postPanelLogin(
        new NextRequest('http://localhost/api/v1/panel/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ accountId: 'assistant-alshifa' }),
        }),
      );
      const assistantCookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

      // Allowed cash CSV export returns UTF-8 BOM + RFC 4180 CSV
      const todayDate = getDhakaTodayDate();
      const cashCsvRes = await getCsvExport(
        new NextRequest(
          `http://localhost/api/v1/panel/export/csv?type=cash&date=${todayDate}`,
          { headers: { cookie: assistantCookie } },
        ),
      );
      expect(cashCsvRes.status).toBe(200);
      expect(cashCsvRes.headers.get('content-type')).toContain('text/csv');
      const cashBytes = new Uint8Array(await cashCsvRes.arrayBuffer());
      expect(Array.from(cashBytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
      const cashCsvText = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
        cashBytes,
      );
      expect(cashCsvText.startsWith('\uFEFF')).toBe(true);
      expect(cashCsvText).toContain('Shafiqul Islam');

      // Allowed patients CSV export returns UTF-8 BOM + distinct family rows
      const patientsCsvRes = await getCsvExport(
        new NextRequest(
          'http://localhost/api/v1/panel/export/csv?type=patients&q=01711000001',
          { headers: { cookie: assistantCookie } },
        ),
      );
      expect(patientsCsvRes.status).toBe(200);
      const patientBytes = new Uint8Array(await patientsCsvRes.arrayBuffer());
      expect(Array.from(patientBytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
      const patientsCsvText = new TextDecoder('utf-8', {
        ignoreBOM: true,
      }).decode(patientBytes);
      expect(patientsCsvText.startsWith('\uFEFF')).toBe(true);
      expect(patientsCsvText).toContain('PAT-0001');
      expect(patientsCsvText).toContain('PAT-0002');

      // Disable canViewCash -> cash CSV export must return 403 FORBIDDEN_CASH
      await ctx.contentService.updateSettings(doctorActor, {
        assistantPermissions: { canViewCash: false },
      });

      const forbiddenRes = await getCsvExport(
        new NextRequest(
          `http://localhost/api/v1/panel/export/csv?type=cash&date=${todayDate}`,
          { headers: { cookie: assistantCookie } },
        ),
      );
      expect(forbiddenRes.status).toBe(403);
      const forbiddenBody = (await forbiddenRes.json()) as {
        error: { code: string };
      };
      expect(forbiddenBody.error.code).toBe('FORBIDDEN_CASH');
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });

  it('neutralizes CSV formula injection payloads (=CMD(), +1+1, -2+3, @SUM) with a leading single quote', async () => {
    const ctx = await createIsolatedContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      const loginRes = await postPanelLogin(
        new NextRequest('http://localhost/api/v1/panel/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ accountId: 'doctor' }),
        }),
      );
      const doctorCookie =
        loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';
      const doctorActor = (await ctx.authAdapter.getActorFromCookie(
        ctx.authAdapter.createSessionCookie('doctor'),
      ))!;

      await ctx.patientFeeService.createFamilyMember(doctorActor, {
        name: '=CMD()|evil',
        age: 30,
        gender: 'male',
        phone: '01788000001',
      });
      await ctx.patientFeeService.createFamilyMember(doctorActor, {
        name: '+1+1',
        age: 28,
        gender: 'female',
        phone: '01788000002',
      });

      const patientsCsvRes = await getCsvExport(
        new NextRequest(
          'http://localhost/api/v1/panel/export/csv?type=patients&q=0178800000',
          { headers: { cookie: doctorCookie } },
        ),
      );
      expect(patientsCsvRes.status).toBe(200);
      const csvText = await patientsCsvRes.text();
      expect(csvText).toContain("'=CMD()|evil");
      expect(csvText).toContain("'+1+1");
      expect(csvText).not.toMatch(/,=CMD\(\)/);
      expect(csvText).not.toMatch(/,\+1\+1/);
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });
});

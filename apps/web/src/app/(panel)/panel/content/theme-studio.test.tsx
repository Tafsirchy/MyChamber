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
  within,
} from '@testing-library/react';
import { NextRequest } from 'next/server';
import { THEME_PRESETS } from '@mychamber/shared/i18n/dictionary';
import { AppProviders } from '@/components/providers/app-providers';
import {
  ContentThemeStudio,
  type ContentWorkspaceData,
} from '@/components/panel/content-theme-studio';
import {
  SettingsView,
  type SettingsWorkspaceData,
} from '@/components/panel/settings-view';
import { PanelShell } from '@/components/panel/panel-shell';
import { PATCH as patchContent } from '@/app/api/v1/panel/content/route';
import { PATCH as patchSettings } from '@/app/api/v1/panel/settings/route';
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
  usePathname: () => '/panel/content',
}));

const tempDirs: string[] = [];

async function createIsolatedContext() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mychamber-t11-'));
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

function buildContentWorkspaceFixture(): ContentWorkspaceData {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  return {
    doctor: seed.doctors[0]!,
    contents: seed.contents,
  };
}

function buildSettingsWorkspaceFixture(): SettingsWorkspaceData {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  return {
    doctor: seed.doctors[0]!,
    chambers: seed.chambers,
  };
}

describe('Task 11: Content & Theme Studio (/panel/content) & Settings (/panel/settings)', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.documentElement.setAttribute('data-theme', 'teal');
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(
      tempDirs
        .splice(0)
        .map((dir) => fs.rm(dir, { recursive: true, force: true })),
    );
  });

  it('selecting blue or plum preset sends PATCH /api/v1/panel/content with { preset }, updates document.documentElement.dataset.theme, keeps action #C2492F invariant, and renders zero interactive Coral buttons or color pickers', async () => {
    const initialData = buildContentWorkspaceFixture();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          theme: {
            ...initialData.doctor.theme,
            preset: 'blue',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          theme: {
            ...initialData.doctor.theme,
            preset: 'plum',
          },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <ContentThemeStudio actor={DOCTOR_ACTOR} initialData={initialData} />
      </AppProviders>,
    );

    // Strictly three presets only — zero free color pickers
    expect(container.querySelectorAll('input[type="color"]')).toHaveLength(0);
    expect(screen.getByTestId('theme-preset-teal')).toBeTruthy();
    expect(screen.getByTestId('theme-preset-blue')).toBeTruthy();
    expect(screen.getByTestId('theme-preset-plum')).toBeTruthy();

    // Select Clinical Blue
    fireEvent.click(screen.getByTestId('theme-preset-blue'));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/panel/content',
        expect.objectContaining({
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ preset: 'blue' }),
        }),
      );
    });

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('blue');
    });
    expect(THEME_PRESETS.blue.action).toBe('#C2492F');

    // Select Royal Plum
    fireEvent.click(screen.getByTestId('theme-preset-plum'));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/panel/content',
        expect.objectContaining({
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ preset: 'plum' }),
        }),
      );
    });

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('plum');
    });
    expect(THEME_PRESETS.plum.action).toBe('#C2492F');

    // Live Patient Site Theme Preview shows constant Warm Coral #C2492F swatch/pill (non-interactive)
    const previewCard = screen.getByTestId('theme-live-preview');
    expect(previewCard.textContent).toContain('#C2492F');
    expect(previewCard.textContent).toContain('Get my serial');

    // ZERO interactive bg-[var(--action)] Coral buttons anywhere on the studio page
    const interactiveCoralButtons = Array.from(
      container.querySelectorAll('button, a'),
    ).filter(
      (el) =>
        typeof el.className === 'string' &&
        (el.className.includes('bg-[var(--action)]') ||
          el.className.includes('bg-action')),
    );
    expect(interactiveCoralButtons).toHaveLength(0);
  });

  it('edits and saves doctor profile and bilingual service/FAQ items with exact PATCH schema, and preserves entered values on 400/500 errors', async () => {
    const initialData = buildContentWorkspaceFixture();

    const fetchMock = vi
      .fn()
      // 1st call: doctor profile save succeeds
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          doctor: {
            ...initialData.doctor,
            name: {
              en: 'Dr. Rafiqul Hasan Updated (DEMO)',
              bn: 'ডা. রফিকুল হাসান আপডেটেড (ডেমো)',
            },
            experienceYears: 16,
          },
        }),
      })
      // 2nd call: service item save fails with 400 to test input preservation
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Slug must be unique and non-empty.',
          },
        }),
      })
      // 3rd call: service item retry succeeds
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'cnt-srv-1',
          doctorId: DEMO_DOCTOR_ID,
          type: 'service',
          slug: 'hypertension-bp-care-v2',
          title: {
            en: 'Hypertension & Kidney Care',
            bn: 'উচ্চ রক্তচাপ ও কিডনি যত্ন',
          },
          body: {
            en: 'Updated evidence-based blood pressure clinic workflow.',
            bn: 'হালনাগাদ প্রমাণভিত্তিক ব্লাড প্রেশার ক্লিনিক সেবা।',
          },
          sortOrder: 1,
          published: true,
          updatedAt: '2026-12-24T13:00:00.000Z',
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <ContentThemeStudio actor={DOCTOR_ACTOR} initialData={initialData} />
      </AppProviders>,
    );

    // 1. Edit & save factual Doctor Profile fields
    const profileForm = screen.getByTestId('doctor-profile-form');
    const nameEnInput = within(profileForm).getByLabelText(
      /Full Name \(English\)/i,
    ) as HTMLInputElement;
    const nameBnInput = within(profileForm).getByLabelText(
      /Full Name \(Bangla\)/i,
    ) as HTMLInputElement;
    const expInput = within(profileForm).getByLabelText(
      /Experience \(Years\)/i,
    ) as HTMLInputElement;

    fireEvent.change(nameEnInput, {
      target: { value: 'Dr. Rafiqul Hasan Updated (DEMO)' },
    });
    fireEvent.change(nameBnInput, {
      target: { value: 'ডা. রফিকুল হাসান আপডেটেড (ডেমো)' },
    });
    fireEvent.change(expInput, { target: { value: '16' } });

    fireEvent.click(
      within(profileForm).getByRole('button', { name: /Save Profile/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, profileReqInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const profilePayload = JSON.parse(String(profileReqInit.body));
    expect(profilePayload).toMatchObject({
      kind: 'profile',
      name: {
        en: 'Dr. Rafiqul Hasan Updated (DEMO)',
        bn: 'ডা. রফিকুল হাসান আপডেটেড (ডেমো)',
      },
      degrees: initialData.doctor.degrees,
      specialty: initialData.doctor.specialty,
      designation: initialData.doctor.designation,
      bio: initialData.doctor.bio,
      phone: initialData.doctor.phone,
      whatsapp: initialData.doctor.whatsapp,
      email: initialData.doctor.email,
      experienceYears: 16,
    });

    // 2. Edit an existing bilingual Service item & trigger 400 error first
    fireEvent.click(screen.getByTestId('edit-content-cnt-srv-1'));

    const itemForm = screen.getByTestId('content-item-form');
    const slugInput = within(itemForm).getByLabelText(
      /URL Slug/i,
    ) as HTMLInputElement;
    const titleEnInput = within(itemForm).getByLabelText(
      /Title \(English\)/i,
    ) as HTMLInputElement;
    const titleBnInput = within(itemForm).getByLabelText(
      /Title \(Bangla\)/i,
    ) as HTMLInputElement;
    const bodyEnInput = within(itemForm).getByLabelText(
      /Details \(English\)/i,
    ) as HTMLTextAreaElement;
    const bodyBnInput = within(itemForm).getByLabelText(
      /Details \(Bangla\)/i,
    ) as HTMLTextAreaElement;

    fireEvent.change(slugInput, {
      target: { value: 'hypertension-bp-care-v2' },
    });
    fireEvent.change(titleEnInput, {
      target: { value: 'Hypertension & Kidney Care' },
    });
    fireEvent.change(titleBnInput, {
      target: { value: 'উচ্চ রক্তচাপ ও কিডনি যত্ন' },
    });
    fireEvent.change(bodyEnInput, {
      target: {
        value: 'Updated evidence-based blood pressure clinic workflow.',
      },
    });
    fireEvent.change(bodyBnInput, {
      target: {
        value: 'হালনাগাদ প্রমাণভিত্তিক ব্লাড প্রেশার ক্লিনিক সেবা।',
      },
    });

    fireEvent.click(
      within(itemForm).getByRole('button', { name: /Save Content Item/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Slug must be unique and non-empty.',
      );
    });

    // Strict input preservation after 400 error
    expect(slugInput.value).toBe('hypertension-bp-care-v2');
    expect(titleEnInput.value).toBe('Hypertension & Kidney Care');
    expect(titleBnInput.value).toBe('উচ্চ রক্তচাপ ও কিডনি যত্ন');
    expect(bodyEnInput.value).toBe(
      'Updated evidence-based blood pressure clinic workflow.',
    );
    expect(bodyBnInput.value).toBe(
      'হালনাগাদ প্রমাণভিত্তিক ব্লাড প্রেশার ক্লিনিক সেবা।',
    );

    // Retry succeeds and submits exact content item schema
    fireEvent.click(
      within(itemForm).getByRole('button', { name: /Save Content Item/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    const [, itemReqInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    const itemPayload = JSON.parse(String(itemReqInit.body));
    expect(itemPayload).toEqual({
      id: 'cnt-srv-1',
      type: 'service',
      slug: 'hypertension-bp-care-v2',
      title: {
        en: 'Hypertension & Kidney Care',
        bn: 'উচ্চ রক্তচাপ ও কিডনি যত্ন',
      },
      body: {
        en: 'Updated evidence-based blood pressure clinic workflow.',
        bn: 'হালনাগাদ প্রমাণভিত্তিক ব্লাড প্রেশার ক্লিনিক সেবা।',
      },
      sortOrder: 1,
      published: true,
    });
  });

  it('SettingsView updates chamber fees, follow-up/report windows, consult pace, lateSkipOffset, assistantPermissions, and showTestimonials with BMDC notice, sends PATCH /api/v1/panel/settings, preserves input on error, and renders zero Coral buttons', async () => {
    const initialData = buildSettingsWorkspaceFixture();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Temporary storage lock error.',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          doctor: {
            ...initialData.doctor,
            lateSkipOffset: 3,
            theme: {
              ...initialData.doctor.theme,
              showTestimonials: true,
            },
            assistantPermissions: {
              canViewCash: false,
              canViewReports: true,
              canViewPrivateNotes: true,
              canCapturePrescription: false,
            },
          },
          chambers: initialData.chambers.map((ch) =>
            ch.id === DEMO_ALSHIFA_CHAMBER_ID
              ? {
                  ...ch,
                  fees: { new: 1200, followUp: 700, report: 200 },
                  followUpDays: 21,
                  reportFreeDays: 10,
                  avgConsultMinutes: 12,
                }
              : ch,
          ),
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <SettingsView actor={DOCTOR_ACTOR} initialData={initialData} />
      </AppProviders>,
    );

    // BMDC compliance notice is visible and showTestimonials starts OFF
    const bmdcNotice = screen.getByTestId('bmdc-testimonials-notice');
    expect(bmdcNotice.textContent).toMatch(/BM&DC|BMDC/i);

    const testimonialsToggle = screen.getByLabelText(
      /Show Patient Testimonials/i,
    ) as HTMLInputElement;
    expect(testimonialsToggle.checked).toBe(false);

    // Update global lateSkipOffset
    const lateSkipInput = screen.getByLabelText(
      /Late-Skip Re-insertion Offset/i,
    ) as HTMLInputElement;
    fireEvent.change(lateSkipInput, { target: { value: '3' } });

    // Update Al-Shifa chamber settings
    const alshifaCard = screen.getByTestId(
      `chamber-settings-${DEMO_ALSHIFA_CHAMBER_ID}`,
    );
    const newFeeInput = within(alshifaCard).getByLabelText(
      /New Visit Fee/i,
    ) as HTMLInputElement;
    const followUpFeeInput = within(alshifaCard).getByLabelText(
      /Follow-up Fee/i,
    ) as HTMLInputElement;
    const reportFeeInput = within(alshifaCard).getByLabelText(
      /Report Review Fee/i,
    ) as HTMLInputElement;
    const followUpDaysInput = within(alshifaCard).getByLabelText(
      /Follow-up Window/i,
    ) as HTMLInputElement;
    const reportFreeDaysInput = within(alshifaCard).getByLabelText(
      /Free Report Window/i,
    ) as HTMLInputElement;
    const avgConsultInput = within(alshifaCard).getByLabelText(
      /Avg\. Consult/i,
    ) as HTMLInputElement;

    fireEvent.change(newFeeInput, { target: { value: '1200' } });
    fireEvent.change(followUpFeeInput, { target: { value: '700' } });
    fireEvent.change(reportFeeInput, { target: { value: '200' } });
    fireEvent.change(followUpDaysInput, { target: { value: '21' } });
    fireEvent.change(reportFreeDaysInput, { target: { value: '10' } });
    fireEvent.change(avgConsultInput, { target: { value: '12' } });

    // Toggle all 4 assistant permissions + showTestimonials
    const canViewCashToggle = screen.getByLabelText(
      /Cash Ledger & Settlement/i,
    ) as HTMLInputElement;
    const canViewReportsToggle = screen.getByLabelText(
      /View Patient Lab Reports/i,
    ) as HTMLInputElement;
    const canViewNotesToggle = screen.getByLabelText(
      /View Doctor Private Notes/i,
    ) as HTMLInputElement;
    const canCaptureRxToggle = screen.getByLabelText(
      /Capture Prescription Photos/i,
    ) as HTMLInputElement;

    fireEvent.click(canViewCashToggle); // true -> false
    fireEvent.click(canViewReportsToggle); // false -> true
    fireEvent.click(canViewNotesToggle); // false -> true
    fireEvent.click(canCaptureRxToggle); // true -> false
    fireEvent.click(testimonialsToggle); // false -> true

    // 1st submit fails with 500 — verify alert + input preservation
    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Temporary storage lock error.',
      );
    });

    expect(newFeeInput.value).toBe('1200');
    expect(lateSkipInput.value).toBe('3');
    expect(canViewCashToggle.checked).toBe(false);
    expect(testimonialsToggle.checked).toBe(true);

    // 2nd submit succeeds with exact payload
    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    const [, reqInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    const payload = JSON.parse(String(reqInit.body));
    expect(payload).toMatchObject({
      lateSkipOffset: 3,
      theme: {
        showTestimonials: true,
      },
      assistantPermissions: {
        canViewCash: false,
        canViewReports: true,
        canViewPrivateNotes: true,
        canCapturePrescription: false,
      },
    });
    const updatedAlshifa = (
      payload.chambers as Array<{
        id: string;
        fees: { new: number; followUp: number; report: number };
        followUpDays: number;
        reportFreeDays: number;
        avgConsultMinutes: number;
      }>
    ).find((ch) => ch.id === DEMO_ALSHIFA_CHAMBER_ID);
    expect(updatedAlshifa).toMatchObject({
      id: DEMO_ALSHIFA_CHAMBER_ID,
      fees: { new: 1200, followUp: 700, report: 200 },
      followUpDays: 21,
      reportFreeDays: 10,
      avgConsultMinutes: 12,
    });

    // ZERO Coral buttons anywhere in SettingsView
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        (el.className.includes('bg-[var(--action)]') ||
          el.className.includes('bg-action')),
    );
    expect(coralElements).toHaveLength(0);
  });

  it('guards ContentThemeStudio & SettingsView with DoctorAccessNotice for assistants and exposes /panel/content & /panel/settings nav links only to doctors in PanelShell', () => {
    const contentData = buildContentWorkspaceFixture();
    const settingsData = buildSettingsWorkspaceFixture();

    const { rerender } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PanelShell
          actor={ASSISTANT_ACTOR}
          chambers={[settingsData.chambers[0]!]}
        >
          <ContentThemeStudio
            actor={ASSISTANT_ACTOR}
            initialData={contentData}
          />
        </PanelShell>
      </AppProviders>,
    );

    expect(screen.getByTestId('doctor-access-notice')).toBeTruthy();
    expect(screen.queryByTestId('theme-preset-blue')).toBeNull();
    expect(screen.queryByRole('link', { name: /Content & Theme/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Settings$/i })).toBeNull();

    rerender(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PanelShell
          actor={ASSISTANT_ACTOR}
          chambers={[settingsData.chambers[0]!]}
        >
          <SettingsView actor={ASSISTANT_ACTOR} initialData={settingsData} />
        </PanelShell>
      </AppProviders>,
    );

    expect(screen.getByTestId('doctor-access-notice')).toBeTruthy();
    expect(screen.queryByTestId('bmdc-testimonials-notice')).toBeNull();

    rerender(
      <AppProviders initialLocale="en" initialTheme="teal">
        <PanelShell actor={DOCTOR_ACTOR} chambers={settingsData.chambers}>
          <SettingsView actor={DOCTOR_ACTOR} initialData={settingsData} />
        </PanelShell>
      </AppProviders>,
    );

    const nav = screen.getByRole('navigation', { name: /Panel navigation/i });
    const contentLink = within(nav).getByRole('link', {
      name: /Content & Theme/i,
    });
    const settingsLink = within(nav).getByRole('link', { name: /^Settings$/i });
    expect(contentLink.getAttribute('href')).toBe('/panel/content');
    expect(settingsLink.getAttribute('href')).toBe('/panel/settings');
  });

  it('server-level persistence: contentService.updateThemePreset(doctorActor, "plum") persists doctor.theme.preset and reflects immediately in getPublicSiteData, and PATCH routes enforce updates', async () => {
    const ctx = await createIsolatedContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      const doctorToken = ctx.authAdapter.createSessionCookie('doctor');
      const doctorActor = (await ctx.authAdapter.getActorFromCookie(
        doctorToken,
      ))!;
      const doctorCookie = `${DEMO_SESSION_COOKIE_NAME}=${doctorToken}`;

      // Direct service persistence check
      const updated = await ctx.contentService.updateThemePreset(
        doctorActor,
        'plum',
      );
      expect(updated.theme.preset).toBe('plum');

      const publicData = await ctx.contentService.getPublicSiteData(
        DEMO_DOCTOR_ID,
      );
      expect(publicData.doctor.theme.preset).toBe('plum');
      expect(THEME_PRESETS[publicData.doctor.theme.preset].action).toBe(
        '#C2492F',
      );

      // Route-level PATCH /api/v1/panel/content with { preset: 'blue' }
      const presetRes = await patchContent(
        new NextRequest('http://localhost/api/v1/panel/content', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            cookie: doctorCookie,
          },
          body: JSON.stringify({ preset: 'blue' }),
        }),
      );
      expect(presetRes.status).toBe(200);
      const afterBlue = await ctx.contentService.getPublicSiteData(
        DEMO_DOCTOR_ID,
      );
      expect(afterBlue.doctor.theme.preset).toBe('blue');

      // Route-level PATCH /api/v1/panel/settings
      const settingsRes = await patchSettings(
        new NextRequest('http://localhost/api/v1/panel/settings', {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            cookie: doctorCookie,
          },
          body: JSON.stringify({
            lateSkipOffset: 4,
            theme: { showTestimonials: false },
            assistantPermissions: {
              canViewCash: true,
              canViewReports: true,
              canViewPrivateNotes: false,
              canCapturePrescription: true,
            },
          }),
        }),
      );
      expect(settingsRes.status).toBe(200);
      const savedSettings = await ctx.contentService.getSettings(doctorActor);
      expect(savedSettings.doctor.lateSkipOffset).toBe(4);
      expect(savedSettings.doctor.assistantPermissions.canViewReports).toBe(
        true,
      );
      expect(savedSettings.doctor.theme.showTestimonials).toBe(false);
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });
});

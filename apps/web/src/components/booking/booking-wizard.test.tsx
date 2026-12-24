import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { AppProviders, useI18n } from '@/components/providers/app-providers';
import { createDemoSeedState } from '@/server/seed/demo-seed';
import type { PublicSiteData } from '@/components/site/types';
import { GET as getCardVcf } from '@/app/api/v1/public/card/vcf/route';
import { BookingWizard } from './booking-wizard';
import {
  LiveQueueTracker,
  type PublicQueueStatus,
} from './live-queue-tracker';
import { QrCardView } from './qr-card-view';

function buildDemoPublicSiteData(): PublicSiteData {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  const doc = seed.doctors[0]!;
  return {
    doctor: {
      id: doc.id,
      slug: doc.slug,
      name: doc.name,
      degrees: doc.degrees,
      specialty: doc.specialty,
      designation: doc.designation,
      bio: doc.bio,
      bmdcNo: doc.bmdcNo,
      isDemo: doc.isDemo,
      phone: doc.phone,
      whatsapp: doc.whatsapp,
      email: doc.email,
      photoUrl: doc.photoUrl,
      languages: doc.languages,
      experienceYears: doc.experienceYears,
      defaultLocale: doc.defaultLocale,
      theme: doc.theme,
    },
    chambers: seed.chambers,
    scheduleRules: seed.scheduleRules,
    sessions: [
      {
        id: 'sess-alshifa-1',
        chamberId: 'ch-alshifa',
        date: '2026-12-25',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 20,
        walkInCapacity: 10,
        capacity: 30,
        onlineBooked: 3,
        walkInBooked: 1,
        booked: 4,
        currentSerial: 1,
        delayMinutes: 0,
        status: 'open',
      },
      {
        id: 'sess-careplus-1',
        chamberId: 'ch-careplus',
        date: '2026-12-26',
        startTime: '16:00',
        endTime: '19:00',
        onlineCapacity: 10,
        walkInCapacity: 0,
        capacity: 10,
        onlineBooked: 2,
        walkInBooked: 0,
        booked: 2,
        currentSerial: 0,
        delayMinutes: 0,
        status: 'open',
      },
    ],
    holidays: seed.holidays,
    contents: seed.contents,
  };
}

describe('BookingWizard', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('disables info_only chamber (Cumilla Medical Camp) and shows its phone number while allowing full and quota chambers', () => {
    const data = buildDemoPublicSiteData();
    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <BookingWizard data={data} />
      </AppProviders>,
    );

    const alshifaBtn = screen.getByRole('button', {
      name: /Al-Shifa Personal Chamber/i,
    });
    const careplusBtn = screen.getByRole('button', {
      name: /CarePlus Diagnostic Centre/i,
    });
    const cumillaBtn = screen.getByRole('button', {
      name: /Cumilla Medical Camp/i,
    });

    expect((alshifaBtn as HTMLButtonElement).disabled).toBe(false);
    expect((careplusBtn as HTMLButtonElement).disabled).toBe(false);
    expect((cumillaBtn as HTMLButtonElement).disabled).toBe(true);

    // Cumilla phone number is shown for calling instead of online booking
    const phoneLink = screen.getByRole('link', { name: /01700000033/i });
    expect(phoneLink.getAttribute('href')).toBe('tel:01700000033');

    // Switching to CarePlus quota chamber updates available sessions (10 capacity - 2 booked = 8 left)
    fireEvent.click(careplusBtn);
    expect(screen.getByText(/Online slots left:\s*8/i)).toBeTruthy();
  });

  it('dynamically reveals guardianConsent checkbox when age < 18 in Step 2 and blocks progression unless checked', async () => {
    const data = buildDemoPublicSiteData();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <BookingWizard data={data} />
      </AppProviders>,
    );

    // Advance Step 1 -> Step 2
    fireEvent.click(screen.getByRole('button', { name: /Continue to Patient Details/i }));

    expect(screen.queryByLabelText(/guardian consent/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/Patient Full Name/i), {
      target: { value: 'Tanvir Ahmed' },
    });
    fireEvent.change(screen.getByLabelText(/Age/i), {
      target: { value: '12' },
    });
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
      target: { value: '01711223344' },
    });
    fireEvent.click(screen.getByLabelText(/privacy notice/i));

    const guardianCheckbox = screen.getByLabelText(/guardian consent/i);
    expect(guardianCheckbox).toBeTruthy();

    // Attempt to submit Step 2 without checking guardian consent
    fireEvent.click(screen.getByRole('button', { name: /Send OTP & Continue/i }));

    expect(
      screen.getByText(/Guardian consent is required for patients under 18/i),
    ).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();

    // Now check guardian consent and proceed
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          challengeId: 'otp-1',
          phone: '01711223344',
          expiresAt: '2026-12-24T12:05:00.000Z',
          previewCode: '4821',
          notification: {
            id: 'ntf-otp-1',
            doctorId: 'dr-rafiqul-demo',
            channel: 'sms',
            recipientPhone: '01711223344',
            template: 'otp_verification',
            message: 'MyChamber verification code: 4821. Valid for 5 minutes.',
            sendAt: '2026-12-24T12:00:00.000Z',
            status: 'sent',
            attempts: 1,
            createdAt: '2026-12-24T12:00:00.000Z',
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    fireEvent.click(guardianCheckbox);
    fireEvent.click(screen.getByRole('button', { name: /Send OTP & Continue/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/OTP Verification Code/i)).toBeTruthy();
    });
  });

  it('preserves all entered patient fields on 401 INVALID_OTP error and displays serial ticket with tracking link on valid OTP submit', async () => {
    const data = buildDemoPublicSiteData();
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    // 1) OTP request succeeds
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          challengeId: 'otp-2',
          phone: '01812345678',
          expiresAt: '2026-12-24T12:05:00.000Z',
          previewCode: '7392',
          notification: {
            id: 'ntf-otp-2',
            doctorId: 'dr-rafiqul-demo',
            channel: 'sms',
            recipientPhone: '01812345678',
            template: 'otp_verification',
            message: 'MyChamber verification code: 7392. Valid for 5 minutes.',
            sendAt: '2026-12-24T12:00:00.000Z',
            status: 'sent',
            attempts: 1,
            createdAt: '2026-12-24T12:00:00.000Z',
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    // 2) First booking submit fails with 401 INVALID_OTP
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'INVALID_OTP',
            message: 'Invalid or expired OTP verification code.',
          },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    // 3) Second booking submit succeeds with 201
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          appointment: {
            id: 'apt-101',
            serial: 5,
            trackingToken: 'TRK-ABC12345',
            status: 'booked',
            visitType: 'new',
            feeExpected: 1000,
          },
          session: data.sessions[0],
          chamber: data.chambers[0],
          notification: {
            id: 'ntf-confirm-1',
            doctorId: 'dr-rafiqul-demo',
            appointmentId: 'apt-101',
            channel: 'sms',
            recipientPhone: '01812345678',
            template: 'booking_confirmed',
            message:
              'Serial #5 confirmed at Al-Shifa Personal Chamber on 2026-12-25. Track: /booking/TRK-ABC12345',
            sendAt: '2026-12-24T12:01:00.000Z',
            status: 'sent',
            attempts: 1,
            createdAt: '2026-12-24T12:01:00.000Z',
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <BookingWizard data={data} />
      </AppProviders>,
    );

    // Step 1 -> Step 2
    fireEvent.click(screen.getByRole('button', { name: /Continue to Patient Details/i }));

    fireEvent.change(screen.getByLabelText(/Patient Full Name/i), {
      target: { value: 'Nusrat Islam' },
    });
    fireEvent.change(screen.getByLabelText(/Age/i), {
      target: { value: '34' },
    });
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
      target: { value: '01812345678' },
    });
    fireEvent.change(screen.getByLabelText(/Chief Complaint/i), {
      target: { value: 'Chest tightness for 2 days' },
    });
    fireEvent.click(screen.getByLabelText(/privacy notice/i));

    // Step 2 -> Step 3
    fireEvent.click(screen.getByRole('button', { name: /Send OTP & Continue/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/OTP Verification Code/i)).toBeTruthy();
    });

    // Submit wrong OTP
    fireEvent.change(screen.getByLabelText(/OTP Verification Code/i), {
      target: { value: '0000' },
    });
    const confirmBtn = screen.getByRole('button', {
      name: /Confirm & Get My Serial/i,
    });
    expect(confirmBtn.className).toContain('bg-[var(--action)]');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Invalid or expired OTP verification code/i),
      ).toBeTruthy();
    });

    // Go back to Step 2 and verify all fields were preserved without clearing
    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(
      (screen.getByLabelText(/Patient Full Name/i) as HTMLInputElement).value,
    ).toBe('Nusrat Islam');
    expect((screen.getByLabelText(/Age/i) as HTMLInputElement).value).toBe('34');
    expect(
      (screen.getByLabelText(/Mobile Number/i) as HTMLInputElement).value,
    ).toBe('01812345678');
    expect(
      (screen.getByLabelText(/Chief Complaint/i) as HTMLTextAreaElement).value,
    ).toBe('Chest tightness for 2 days');

    // Return to Step 3 directly (OTP already requested) or via Back/Next
    fireEvent.click(
      screen.getByRole('button', { name: /Continue to OTP Verification/i }),
    );
    fireEvent.change(screen.getByLabelText(/OTP Verification Code/i), {
      target: { value: '7392' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Confirm & Get My Serial/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/#5/)).toBeTruthy();
    });

    const trackLink = screen.getByRole('link', { name: /Track Live Queue/i });
    expect(trackLink.getAttribute('href')).toBe('/booking/TRK-ABC12345');
  });
});

describe('LiveQueueTracker', () => {
  beforeEach(() => {
    cleanup();
  });

  it('renders StatusBadge, currentSerial, patientsAhead, and explicit estimated wait-time disclaimer', () => {
    const queueData: PublicQueueStatus = {
      trackingToken: 'TRK-LIVE1',
      serial: 8,
      status: 'arrived',
      visitType: 'new',
      patientName: 'Kamrul Hasan',
      feeExpected: 1000,
      feePaid: 0,
      doctorName: {
        en: 'Dr. Rafiqul Hasan (DEMO)',
        bn: 'ডা. রফিকুল হাসান (ডেমো)',
      },
      chamberName: {
        en: 'Al-Shifa Personal Chamber',
        bn: 'আল-শিফা পার্সোনাল চেম্বার',
      },
      chamberArea: {
        en: 'Dhanmondi, Dhaka',
        bn: 'ধানমন্ডি, ঢাকা',
      },
      chamberAddress: {
        en: 'House 24, Road 6, Dhanmondi, Dhaka 1205',
        bn: 'বাড়ি ২৪, রোড ৬, ধানমন্ডি, ঢাকা ১২০৫',
      },
      chamberPhone: '01700000011',
      sessionId: 'sess-alshifa-1',
      sessionDate: '2026-12-25',
      startTime: '17:00',
      endTime: '21:00',
      sessionStatus: 'open',
      delayMinutes: 15,
      currentSerial: 4,
      patientsAhead: 3,
      estimatedWaitMinutes: 45,
      isEstimate: true,
      estimateDisclaimer: {
        en: 'Estimated wait time only; actual consultation duration varies by clinical need.',
        bn: 'এটি শুধুমাত্র আনুমানিক অপেক্ষার সময়; রোগীর প্রয়োজন অনুযায়ী সময় কম-বেশি হতে পারে।',
      },
      canCancel: true,
    };

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <LiveQueueTracker initialData={queueData} />
      </AppProviders>,
    );

    // StatusBadge renders icon + text
    const badge = container.querySelector('[data-status="arrived"]');
    expect(badge).not.toBeNull();
    expect(badge?.querySelector('svg')).not.toBeNull();
    expect(badge?.textContent).toContain('Arrived');

    // Serial, currentSerial, patientsAhead, delay
    expect(container.textContent).toContain('#8');
    expect(container.textContent).toContain('#4');
    expect(container.textContent).toContain('3');
    expect(container.textContent).toContain('45');
    expect(container.textContent).toContain('15');

    // Explicit wait-time estimate disclaimer
    expect(
      screen.getByText(/Estimated time only — actual consultation time varies by patient/i),
    ).toBeTruthy();
  });

  it('supports EN/BN disclaimer switching and 1-tap self-cancellation', async () => {
    const queueData: PublicQueueStatus = {
      trackingToken: 'TRK-LIVE1',
      serial: 8,
      status: 'booked',
      visitType: 'new',
      patientName: 'Kamrul Hasan',
      feeExpected: 1000,
      feePaid: 0,
      doctorName: {
        en: 'Dr. Rafiqul Hasan (DEMO)',
        bn: 'ডা. রফিকুল হাসান (ডেমো)',
      },
      chamberName: {
        en: 'Al-Shifa Personal Chamber',
        bn: 'আল-শিফা পার্সোনাল চেম্বার',
      },
      chamberArea: {
        en: 'Dhanmondi, Dhaka',
        bn: 'ধানমন্ডি, ঢাকা',
      },
      chamberAddress: {
        en: 'House 24, Road 6, Dhanmondi, Dhaka 1205',
        bn: 'বাড়ি ২৪, রোড ৬, ধানমন্ডি, ঢাকা ১২০৫',
      },
      chamberPhone: '01700000011',
      sessionId: 'sess-alshifa-1',
      sessionDate: '2026-12-25',
      startTime: '17:00',
      endTime: '21:00',
      sessionStatus: 'open',
      delayMinutes: 0,
      currentSerial: 2,
      patientsAhead: 5,
      estimatedWaitMinutes: 50,
      isEstimate: true,
      estimateDisclaimer: {
        en: 'Estimated wait time only; actual consultation duration varies by clinical need.',
        bn: 'এটি শুধুমাত্র আনুমানিক অপেক্ষার সময়; রোগীর প্রয়োজন অনুযায়ী সময় কম-বেশি হতে পারে।',
      },
      canCancel: true,
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch');
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ appointment: { status: 'cancelled' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...queueData,
            status: 'cancelled',
            patientsAhead: 0,
            estimatedWaitMinutes: 0,
            canCancel: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    function TrackerProbe() {
      const { toggleLocale } = useI18n();
      return (
        <div>
          <button type="button" onClick={toggleLocale}>
            Switch Locale
          </button>
          <LiveQueueTracker initialData={queueData} />
        </div>
      );
    }

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <TrackerProbe />
      </AppProviders>,
    );

    fireEvent.click(screen.getByText('Switch Locale'));
    expect(
      screen.getByText(/এটি আনুমানিক সময় — প্রকৃত সময় রোগী ভেদে পরিবর্তিত হতে পারে/),
    ).toBeTruthy();

    fireEvent.click(screen.getByText('Switch Locale'));
    fireEvent.click(screen.getByRole('button', { name: /Cancel My Serial/i }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, Cancel Serial/i }));

    await waitFor(() => {
      const cancelledBadge = container.querySelector('[data-status="cancelled"]');
      expect(cancelledBadge).not.toBeNull();
    });
  });
});

describe('QrCardView & vCard endpoint', () => {
  beforeEach(() => {
    cleanup();
  });

  it('renders SVG QR card with Save Contact (.vcf) link and serves valid text/vcard', async () => {
    const data = buildDemoPublicSiteData();
    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <QrCardView
          data={data}
          initialSiteUrl="http://localhost:3000/"
          initialQrSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21"><path d="M0 0h7v7H0z" /></svg>'
        />
      </AppProviders>,
    );

    const qrImg = screen.getByRole('img', {
      name: /QR code linking to doctor chamber website/i,
    });
    expect(qrImg.querySelector('svg')).not.toBeNull();

    const vcfLink = screen.getByRole('link', { name: /Save Contact/i });
    expect(vcfLink.getAttribute('href')).toBe('/api/v1/public/card/vcf');
    expect(container.textContent).toContain('DEMO');

    const response = await getCardVcf();
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/vcard');
    const vcfText = await response.text();
    expect(vcfText).toContain('BEGIN:VCARD');
    expect(vcfText).toContain('FN:Dr. Rafiqul Hasan (DEMO)');
    expect(vcfText).toContain('TITLE:Internal Medicine & Cardiology');
    expect(vcfText).toContain('ORG:Al-Shifa Personal Chamber');
    expect(vcfText).toContain('TEL;TYPE=WORK,VOICE:01700000000');
    expect(vcfText).toContain('ADR;TYPE=WORK:');
    expect(vcfText).toContain('NOTE:DEMO PROFILE');
    expect(vcfText).toContain('END:VCARD');
  });
});

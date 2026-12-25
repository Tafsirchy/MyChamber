import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppProviders } from '@/components/providers/app-providers';
import { createDemoSeedState } from '@/server/seed/demo-seed';
import { SiteFooter, extractBookingToken } from './site-footer';
import type { PublicDoctor } from './types';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

function buildDemoDoctor(): PublicDoctor {
  const seed = createDemoSeedState(new Date('2026-12-24T12:00:00.000Z'));
  const doc = seed.doctors[0]!;
  return {
    id: doc.id,
    slug: doc.slug,
    name: doc.name,
    degrees: doc.degrees,
    specialty: doc.specialty,
    designation: doc.designation,
    bio: doc.bio,
    bmdcNo: doc.bmdcNo,
    experienceYears: doc.experienceYears,
    phone: doc.phone,
    whatsapp: doc.whatsapp,
    email: doc.email,
    photoUrl: doc.photoUrl,
    languages: doc.languages,
    isDemo: doc.isDemo,
    defaultLocale: doc.defaultLocale,
    theme: doc.theme,
  };
}

describe('SiteFooter (Option 1 — Ink Teal Anchor + Utility)', () => {
  beforeEach(() => {
    cleanup();
    pushMock.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('extracts clean booking tokens from raw tokens and full URLs', () => {
    expect(extractBookingToken('tok-abc123')).toBe('tok-abc123');
    expect(
      extractBookingToken('https://example.com/booking/tok-xyz_99?ref=sms'),
    ).toBe('tok-xyz_99');
    expect(extractBookingToken('/booking/tok-demo-01')).toBe('tok-demo-01');
    expect(extractBookingToken('   ')).toBe('');
  });

  it('renders Ink Teal ground with zero Coral buttons, validates token input while preserving it, and routes valid token', () => {
    const doctor = buildDemoDoctor();
    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <SiteFooter doctor={doctor} />
      </AppProviders>,
    );

    const footer = container.querySelector('footer')!;
    expect(footer.className).toContain('bg-foreground');

    const coralElements = Array.from(footer.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(0);

    const input = screen.getByLabelText(
      /Booking token or tracking link/i,
    ) as HTMLInputElement;
    const trackBtn = screen.getByRole('button', { name: /^Track$/i });

    // Invalid short token shows error and preserves input
    fireEvent.change(input, { target: { value: 'ab' } });
    fireEvent.click(trackBtn);
    expect(screen.getByRole('alert').textContent).toContain('valid booking token');
    expect(input.value).toBe('ab');
    expect(pushMock).not.toHaveBeenCalled();

    // Full URL routes straight to /booking/<token>
    fireEvent.change(input, {
      target: { value: 'https://mychamber.local/booking/tok-live-42' },
    });
    fireEvent.click(trackBtn);
    expect(pushMock).toHaveBeenCalledWith('/booking/tok-live-42');
  });

  it('copies chamber phone number, switches locale to Bangla, and scrolls smoothly back to top', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const scrollToSpy = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation(() => undefined);

    const doctor = buildDemoDoctor();
    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <SiteFooter doctor={doctor} />
      </AppProviders>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Copy phone number/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(doctor.phone);
      expect(screen.getByText('Copied')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Back to top/i }));
    expect(scrollToSpy).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Switch to Bangla/i }));
    expect(
      screen.getByText('আগেই বুক করেছেন? লাইভ সিরিয়াল দেখুন'),
    ).toBeTruthy();
    expect(screen.getAllByText('রোগীদের জন্য').length).toBeGreaterThanOrEqual(1);
  });

  it('saves last tracked token for quick resume, supports clearing input, and announces clipboard failure gracefully', async () => {
    window.localStorage.clear();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });

    const doctor = buildDemoDoctor();
    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <SiteFooter doctor={doctor} />
      </AppProviders>,
    );

    // Brand name links cleanly to / for full reload
    const brandLink = screen.getByRole('link', { name: doctor.name.en });
    expect(brandLink.getAttribute('href')).toBe('/');

    // Token clear button + localStorage resume pill
    const input = screen.getByLabelText(
      /Booking token or tracking link/i,
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'tok-resume-99' } });
    fireEvent.click(screen.getByRole('button', { name: /Clear tracking input/i }));
    expect(input.value).toBe('');

    fireEvent.change(input, { target: { value: 'tok-resume-99' } });
    fireEvent.click(screen.getByRole('button', { name: /^Track$/i }));
    expect(window.localStorage.getItem('mychamber_last_booking_token')).toBe(
      'tok-resume-99',
    );
    const resumeLink = screen.getByTestId('footer-resume-token');
    expect(resumeLink.getAttribute('href')).toBe('/booking/tok-resume-99');

    // Clipboard failure shows non-blocking inline fallback message
    fireEvent.click(screen.getByRole('button', { name: /Copy phone number/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Copy unavailable — tap the phone number/i),
      ).toBeTruthy();
    });

    // Mobile accordion toggle updates aria-expanded cleanly
    const patientsToggle = screen.getByRole('button', { name: /For Patients/i });
    expect(patientsToggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(patientsToggle);
    expect(patientsToggle.getAttribute('aria-expanded')).toBe('true');
  });
});

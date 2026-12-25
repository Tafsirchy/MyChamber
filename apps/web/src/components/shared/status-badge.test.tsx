import { describe, expect, it, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { AppointmentStatus } from '@mychamber/shared';
import { AppProviders, useI18n } from '@/components/providers/app-providers';
import { createDemoSeedState } from '@/server/seed/demo-seed';
import { StatusBadge } from './status-badge';
import { HomeView } from '@/components/site/home-view';
import { ArticlesView } from '@/components/site/articles-view';
import { ScheduleView } from '@/components/site/schedule-view';
import { getDhakaTodayDate } from '@/components/site/formatters';
import type { PublicSiteData } from '@/components/site/types';

const ALL_STATUSES: AppointmentStatus[] = [
  'booked',
  'arrived',
  'in_consultation',
  'done',
  'skipped',
  'cancelled',
  'no_show',
];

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
    sessions: seed.sessions.map((s) => ({
      id: s.id,
      chamberId: s.chamberId,
      date: s.date,
      startTime: s.startTime,
      endTime: s.endTime,
      onlineCapacity: s.onlineCapacity,
      walkInCapacity: s.walkInCapacity,
      capacity: s.capacity,
      onlineBooked: s.onlineBooked,
      walkInBooked: s.walkInBooked,
      booked: s.booked,
      currentSerial: s.currentSerial,
      delayMinutes: s.delayMinutes,
      status: s.status,
    })),
    holidays: seed.holidays,
    contents: seed.contents,
  };
}

describe('StatusBadge', () => {
  beforeEach(() => {
    cleanup();
  });

  it('renders an SVG Lucide icon (aria-hidden="true") and localized text for all 7 statuses in EN and BN', () => {
    for (const locale of ['en', 'bn'] as const) {
      cleanup();
      const { container } = render(
        <div>
          {ALL_STATUSES.map((status) => (
            <div key={status} data-testid={`badge-${status}`}>
              <StatusBadge status={status} locale={locale} />
            </div>
          ))}
        </div>,
      );

      for (const status of ALL_STATUSES) {
        const wrapper = screen.getByTestId(`badge-${status}`);
        const svg = wrapper.querySelector('svg');
        expect(svg, `Expected SVG icon for ${status} (${locale})`).not.toBeNull();
        expect(svg?.getAttribute('aria-hidden')).toBe('true');
        expect(wrapper.textContent?.trim().length).toBeGreaterThan(0);
      }

      // Ensure EN and BN text are distinct for each status
      if (locale === 'bn') {
        expect(container.textContent).toContain('বুকড');
        expect(container.textContent).toContain('উপস্থিত');
        expect(container.textContent).toContain('সম্পন্ন');
      } else {
        expect(container.textContent).toContain('Booked');
        expect(container.textContent).toContain('Arrived');
        expect(container.textContent).toContain('Done');
      }
    }
  });

  it('applies Amber background (bg-[var(--warning)]) paired with Ink Teal text (text-[var(--foreground)]) for skipped status', () => {
    render(<StatusBadge status="skipped" locale="en" />);
    const badge = screen.getByText('Skipped').closest('span');
    expect(badge).not.toBeNull();
    expect(badge?.className).toContain('bg-[var(--warning)]');
    expect(badge?.className).toContain('text-[var(--foreground)]');
    expect(badge?.className).not.toContain('text-white');
  });
});

describe('HomeView', () => {
  beforeEach(() => {
    cleanup();
  });

  it('renders DEMO badge, BMDC A-00000-DEMO, Where the Doctor Sits Today box, and restricts bg-[var(--action)] solely to Get my serial CTA', () => {
    const data = buildDemoPublicSiteData();
    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <HomeView data={data} />
      </AppProviders>,
    );

    expect(screen.getByText('DEMO')).toBeTruthy();
    expect(container.textContent).toContain('A-00000-DEMO');
    expect(screen.getByText('Where the Doctor Sits Today')).toBeTruthy();

    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );

    expect(coralElements).toHaveLength(1);
    expect(coralElements[0]?.textContent).toContain('Get my serial');

    // Secondary links must NOT use Coral
    const scheduleLink = screen.getByRole('link', { name: /view schedule/i });
    expect(scheduleLink.className).not.toContain('bg-[var(--action)]');

    // Interactive BMDC info toggle
    fireEvent.click(screen.getByRole('button', { name: /BMDC: A-00000-DEMO/i }));
    expect(screen.getByText(/Demo registration placeholder/i)).toBeTruthy();

    // Interactive Hero Chamber Switcher dynamically updates Get my serial href & Live Desk
    const chamberGroup = screen.getByRole('group', { name: /^Select chamber$/i });
    const careplusTab = Array.from(chamberGroup.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('CarePlus'),
    )!;
    fireEvent.click(careplusTab);
    expect(screen.getByTestId('hero-live-desk').textContent).toContain(
      'CarePlus Diagnostic Centre',
    );
    expect(coralElements[0]?.getAttribute('href')).toBe(
      '/book?chamber=ch-careplus',
    );

    // Interactive Fee Quick-Check pills update explanation
    fireEvent.click(screen.getByRole('button', { name: /Follow-up ·/i }));
    expect(screen.getByTestId('hero-fee-explanation').textContent).toContain(
      'Reduced follow-up fee applies within 14 days',
    );
    fireEvent.click(screen.getByRole('button', { name: /Report · Free/i }));
    expect(screen.getByTestId('hero-fee-explanation').textContent).toContain(
      'free within 7 days',
    );
  });

  it('renders doctor portrait with alt text, 3-step visit guide, preparation checklist & direct card block, articles preview, chamber media gallery, and still strictly 1 Coral CTA', () => {
    const data = buildDemoPublicSiteData();
    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <HomeView data={data} />
      </AppProviders>,
    );

    // Doctor portrait with descriptive alt & local image path
    const portrait = screen.getByAltText(/Dr\. Rafiqul Hasan/i) as HTMLImageElement;
    expect(portrait).toBeTruthy();
    expect(portrait.getAttribute('src')).toBe('/images/demo-doctor-portrait.jpg');

    // Section 1: 3 calm steps (Combination 1+2 Expanding Editorial Filmstrip)
    expect(
      screen.getByRole('heading', {
        name: /How Your Chamber Visit Works in 3 Calm Steps/i,
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: /Pick chamber & date in under a minute/i,
      }),
    ).toBeTruthy();
    expect(
      screen.getByLabelText(/Track live serial from home/i),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: /Upload lab reports before your visit/i,
      }),
    ).toBeTruthy();

    // Section 2: Before You Arrive checklist + Direct Assistance & Digital Visiting Card
    expect(
      screen.getByRole('heading', { name: /Before You Arrive/i }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        name: /Direct Assistance & Digital Visiting Card/i,
      }),
    ).toBeTruthy();
    const callChamberLink = screen.getByRole('link', { name: /Call Chamber/i });
    const whatsappLink = screen.getByRole('link', { name: /WhatsApp/i });
    const digitalCardLink = screen.getByRole('link', {
      name: /Digital QR Visiting Card/i,
    });
    expect(callChamberLink.className).not.toContain('bg-[var(--action)]');
    expect(whatsappLink.className).not.toContain('bg-[var(--action)]');
    expect(digitalCardLink.className).not.toContain('bg-[var(--action)]');
    expect(digitalCardLink.getAttribute('href')).toBe('/card');

    // Chambers section: comma-formatted fees, grouped schedule, and mode-aware footer actions
    expect(container.textContent).toContain('৳1,000');
    expect(container.textContent).toContain('৳1,200');
    expect(screen.getAllByRole('link', { name: /Book Slot/i })).toHaveLength(2);
    expect(screen.getByRole('link', { name: /01700000033/i })).toBeTruthy();

    // Section 3: Health Awareness Articles & Videos preview
    expect(
      screen.getByRole('heading', {
        name: /Health Awareness Articles & Videos/i,
      }),
    ).toBeTruthy();
    expect(container.textContent).toContain(
      'Understanding Blood Pressure Readings at Home',
    );
    expect(container.textContent).toContain(
      'How to Measure BP Correctly at Home (3 min)',
    );

    // Section 4: Chamber Environment & Media Gallery
    expect(
      screen.getByRole('heading', {
        name: /Chamber Environment & Media Gallery/i,
      }),
    ).toBeTruthy();
    const consultationImg = screen.getByAltText(
      /Private Consultation Desk/i,
    ) as HTMLImageElement;
    const waitingImg = screen.getByAltText(
      /Calm Waiting Lounge/i,
    ) as HTMLImageElement;
    expect(consultationImg.getAttribute('src')).toBe(
      '/images/demo-chamber-consultation.jpg',
    );
    expect(waitingImg.getAttribute('src')).toBe(
      '/images/demo-chamber-waiting.jpg',
    );

    // Strictly 1 Warm Coral bg-[var(--action)] CTA across the entire HomeView
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(1);
    expect(coralElements[0]?.textContent).toContain('Get my serial');

    // Interactive 3-step filmstrip switcher defaults to Step 2 (Live Tracker) and switches to Step 1 & Step 3 tickets
    const initialStage = screen.getByTestId('interactive-step-stage');
    expect(initialStage.querySelector('img')?.getAttribute('src')).toBe(
      '/images/demo-chamber-waiting.jpg',
    );
    expect(initialStage.textContent).toContain('Your Serial #');
    fireEvent.click(
      screen.getByRole('button', {
        name: /Upload lab reports before your visit/i,
      }),
    );
    const reportsStage = screen.getByTestId('interactive-step-stage');
    expect(reportsStage.querySelector('img')?.getAttribute('src')).toBe(
      '/images/demo-ecg-cardiology-prep.jpg',
    );
    expect(reportsStage.textContent).toContain('ECG_Report.pdf');

    // Interactive Before You Arrive checklist image queue: checking each item closes its image -> shows next -> All done!
    expect(screen.getByTestId('prep-progress-pill').textContent).toBe(
      '0/5 ready',
    );
    const prepQueue = screen.getByTestId('prep-image-queue');
    expect(prepQueue.querySelector('img')?.getAttribute('src')).toBe(
      '/images/demo-patient-prep-folder.jpg',
    );

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(5);

    // Check item 1 -> image advances to item 2 (ECG & Lab Reports)
    fireEvent.click(checkboxes[0]!);
    expect(screen.getByTestId('prep-progress-pill').textContent).toBe(
      '1/5 ready',
    );
    expect(prepQueue.querySelector('img')?.getAttribute('src')).toBe(
      '/images/demo-ecg-cardiology-prep.jpg',
    );

    // Check remaining 4 items -> shows All done!
    fireEvent.click(checkboxes[1]!);
    fireEvent.click(checkboxes[2]!);
    fireEvent.click(checkboxes[3]!);
    fireEvent.click(checkboxes[4]!);

    expect(screen.getByTestId('prep-progress-pill').textContent).toContain(
      'All done',
    );
    expect(screen.getByTestId('prep-all-done').textContent).toContain(
      'All done!',
    );

    // Reset checklist restores item 1
    fireEvent.click(screen.getByRole('button', { name: /Reset checklist/i }));
    expect(screen.getByTestId('prep-progress-pill').textContent).toBe(
      '0/5 ready',
    );
    expect(prepQueue.querySelector('img')?.getAttribute('src')).toBe(
      '/images/demo-patient-prep-folder.jpg',
    );

    // Interactive Services editorial index symptom filter
    const servicesIndex = screen.getByTestId('services-editorial-index');
    expect(servicesIndex.querySelectorAll('a')).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: /Reports & Labs/i }));
    expect(servicesIndex.textContent).toContain(
      'ECG, Echo & Lab Report Consultation',
    );
    expect(servicesIndex.textContent).not.toContain(
      'Fever & Adult Internal Medicine',
    );
    fireEvent.click(screen.getByRole('button', { name: /All Areas/i }));
    expect(servicesIndex.querySelectorAll('a')).toHaveLength(6);

    // Interactive Health Guides spotlight + playlist switching & filter sync
    const guideSpotlight = screen.getByTestId('health-guide-spotlight');
    const guidePlaylist = screen.getByTestId('health-guide-playlist');
    expect(guideSpotlight.textContent).toContain(
      'Understanding Blood Pressure Readings at Home',
    );
    expect(guidePlaylist.querySelectorAll('button')).toHaveLength(5);
    fireEvent.click(
      screen.getByRole('button', {
        name: /How to Measure BP Correctly at Home/i,
      }),
    );
    expect(screen.getByTestId('health-guide-spotlight').textContent).toContain(
      'Open Video Guide',
    );
    fireEvent.click(screen.getByRole('button', { name: /Videos\s*2/i }));
    expect(
      screen.getByTestId('health-guide-playlist').querySelectorAll('button'),
    ).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /^All\s*5$/i }));

    // Interactive Gallery diptych opens accessible fullscreen lightbox & supports keyboard cycling
    fireEvent.click(
      screen.getByRole('button', { name: /Calm Waiting Lounge/i }),
    );
    const lightbox = screen.getByTestId('gallery-lightbox');
    expect(lightbox.textContent).toContain('Calm Waiting Lounge');
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByTestId('gallery-lightbox').textContent).toContain(
      'Private Consultation Desk',
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('gallery-lightbox')).toBeNull();
  });

  it('switches HomeView headings, fees, services, and FAQs instantaneously when toggling EN <-> BN', () => {
    const data = buildDemoPublicSiteData();

    function LocaleProbe() {
      const { toggleLocale } = useI18n();
      return (
        <div>
          <button type="button" onClick={toggleLocale}>
            Switch Locale
          </button>
          <HomeView data={data} />
        </div>
      );
    }

    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <LocaleProbe />
      </AppProviders>,
    );

    expect(screen.getByText('Where the Doctor Sits Today')).toBeTruthy();
    expect(container.textContent).toContain('Hypertension & Blood Pressure Management');

    fireEvent.click(screen.getByText('Switch Locale'));

    expect(screen.getByText('আজ ডাক্তার কোথায় বসছেন')).toBeTruthy();
    expect(screen.getByText('সিরিয়াল নিন')).toBeTruthy();
    expect(container.textContent).toContain('উচ্চ রক্তচাপ ও ব্লাড প্রেশার চিকিৎসা');
  });

  it('matches today session using Asia/Dhaka date instead of UTC midnight', () => {
    const utcNight = new Date('2026-12-24T20:00:00.000Z');
    const dhakaDate = getDhakaTodayDate(utcNight);
    expect(dhakaDate).toBe('2026-12-25');

    const data = buildDemoPublicSiteData();
    data.sessions = [
      {
        id: 'sess-yesterday-utc',
        chamberId: data.chambers[0]!.id,
        date: '2026-12-24',
        startTime: '17:00',
        endTime: '21:00',
        onlineCapacity: 20,
        walkInCapacity: 10,
        capacity: 30,
        onlineBooked: 5,
        walkInBooked: 2,
        booked: 7,
        currentSerial: 3,
        delayMinutes: 0,
        status: 'open',
      },
      {
        id: 'sess-dhaka-today',
        chamberId: data.chambers[1]!.id,
        date: '2026-12-25',
        startTime: '16:00',
        endTime: '19:00',
        onlineCapacity: 10,
        walkInCapacity: 0,
        capacity: 10,
        onlineBooked: 2,
        walkInBooked: 0,
        booked: 2,
        currentSerial: 9,
        delayMinutes: 0,
        status: 'open',
      },
    ];

    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <HomeView data={data} todayDate={dhakaDate} />
      </AppProviders>,
    );

    const sittingBox = screen.getByLabelText('Where the Doctor Sits Today');
    expect(sittingBox.textContent).toContain('CarePlus Diagnostic Centre');
    expect(sittingBox.textContent).toContain('#9');
  });
});

describe('ScheduleView', () => {
  beforeEach(() => {
    cleanup();
  });

  it('renders booking-mode badges and filters chambers by area/chamber', () => {
    const data = buildDemoPublicSiteData();
    render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <ScheduleView data={data} />
      </AppProviders>,
    );

    expect(screen.getByText('Full Booking')).toBeTruthy();
    expect(screen.getByText('Online Quota')).toBeTruthy();
    expect(screen.getByText('Info Only')).toBeTruthy();

    const uttaraFilter = screen.getByRole('button', {
      name: /Uttara, Dhaka/i,
    });
    fireEvent.click(uttaraFilter);

    expect(
      screen.getByRole('heading', { name: 'CarePlus Diagnostic Centre' }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('heading', { name: 'Al-Shifa Personal Chamber' }),
    ).toBeNull();
  });
});

describe('ArticlesView', () => {
  beforeEach(() => {
    cleanup();
  });

  it('filters between All, Articles, and Videos, displays medical disclaimer, and keeps single Coral CTA', () => {
    const data = buildDemoPublicSiteData();
    const { container } = render(
      <AppProviders initialLocale="en" initialTheme="teal">
        <ArticlesView data={data} />
      </AppProviders>,
    );

    expect(
      screen.getByText('Understanding Blood Pressure Readings at Home'),
    ).toBeTruthy();
    expect(
      screen.getByText('How to Measure BP Correctly at Home (3 min)'),
    ).toBeTruthy();
    expect(screen.getByText(/Medical Education Disclaimer/i)).toBeTruthy();

    // Filter to Videos only
    fireEvent.click(screen.getByRole('button', { name: /Videos \(2\)/i }));
    expect(
      screen.queryByText('Understanding Blood Pressure Readings at Home'),
    ).toBeNull();
    expect(
      screen.getByText('How to Measure BP Correctly at Home (3 min)'),
    ).toBeTruthy();

    // Filter to Articles only
    fireEvent.click(screen.getByRole('button', { name: /Articles \(3\)/i }));
    expect(
      screen.getByText('Understanding Blood Pressure Readings at Home'),
    ).toBeTruthy();
    expect(
      screen.queryByText('How to Measure BP Correctly at Home (3 min)'),
    ).toBeNull();

    // Strictly 1 Warm Coral bg-[var(--action)] CTA
    const coralElements = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        typeof el.className === 'string' &&
        el.className.includes('bg-[var(--action)]'),
    );
    expect(coralElements).toHaveLength(1);
    expect(coralElements[0]?.textContent).toContain('Get my serial');
  });
});

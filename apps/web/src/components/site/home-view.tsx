'use client';

import { useMemo } from 'react';
import { getDhakaTodayDate } from './formatters';
import { CalmStepsSection } from './home/calm-steps-section';
import { ChamberGallerySection } from './home/chamber-gallery-section';
import { ChambersSection } from './home/chambers-section';
import { FaqSection } from './home/faq-section';
import { HealthGuidesSection } from './home/health-guides-section';
import { HeroSection } from './home/hero-section';
import { PreparationSection } from './home/preparation-section';
import { ServicesSection } from './home/services-section';
import type { PublicSiteData } from './types';

/**
 * Primary bilingual Patient Site home view:
 * Composes modular editorial sections for hero/live sitting status, 3 calm steps,
 * chambers & fees, interactive visit preparation checklist, services, health guides,
 * chamber gallery spotlight, and FAQ accordion.
 */
export function HomeView({
  data,
  todayDate,
}: {
  data: PublicSiteData;
  todayDate?: string;
}) {
  const { doctor, chambers, scheduleRules, sessions, holidays, contents } =
    data;

  const services = useMemo(
    () => contents.filter((c) => c.type === 'service'),
    [contents],
  );
  const faqs = useMemo(
    () => contents.filter((c) => c.type === 'faq'),
    [contents],
  );
  const articlesAndVideos = useMemo(
    () => contents.filter((c) => c.type === 'article' || c.type === 'video'),
    [contents],
  );
  const galleryItems = useMemo(
    () => contents.filter((c) => c.type === 'gallery'),
    [contents],
  );

  const chamberMap = useMemo(
    () => new Map(chambers.map((c) => [c.id, c])),
    [chambers],
  );

  const effectiveToday = todayDate ?? getDhakaTodayDate();

  const sortedActiveSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.status !== 'cancelled')
        .sort((a, b) => {
          const dateCmp = a.date.localeCompare(b.date);
          return dateCmp !== 0 ? dateCmp : a.startTime.localeCompare(b.startTime);
        }),
    [sessions],
  );

  const todaySession = useMemo(() => {
    const todayMatches = sortedActiveSessions.filter(
      (s) => s.date === effectiveToday,
    );
    const upcomingOpen = sortedActiveSessions.filter(
      (s) => s.date >= effectiveToday && s.status === 'open',
    );
    return (
      todayMatches.find((s) => s.status === 'open') ??
      todayMatches[0] ??
      upcomingOpen[0] ??
      sortedActiveSessions.find((s) => s.status === 'open') ??
      sortedActiveSessions[0] ??
      null
    );
  }, [sortedActiveSessions, effectiveToday]);

  const todayChamber = todaySession
    ? (chamberMap.get(todaySession.chamberId) ?? chambers[0] ?? null)
    : (chambers[0] ?? null);

  return (
    <div className="mx-auto max-w-6xl space-y-14 px-4 py-8 sm:px-6 sm:py-10">
      <HeroSection
        doctor={doctor}
        chambers={chambers}
        sessions={sessions}
        todaySession={todaySession}
        todayChamber={todayChamber}
        todayDate={effectiveToday}
        holidays={holidays}
      />

      <CalmStepsSection
        currentSerial={todaySession?.currentSerial}
        chamberName={todayChamber?.name}
        fees={todayChamber?.fees}
        avgConsultMinutes={todayChamber?.avgConsultMinutes}
        sessionStartTime={todaySession?.startTime}
        sessionEndTime={todaySession?.endTime}
      />

      <ChambersSection
        chambers={chambers}
        scheduleRules={scheduleRules}
        sessions={sessions}
        todayDate={effectiveToday}
      />

      <PreparationSection
        doctor={doctor}
        todayChamber={todayChamber}
        todaySession={todaySession}
      />

      <ServicesSection services={services} />

      <HealthGuidesSection items={articlesAndVideos} />

      <ChamberGallerySection galleryItems={galleryItems} />

      <FaqSection
        faqs={faqs}
        showTestimonials={doctor.theme.showTestimonials}
      />
    </div>
  );
}

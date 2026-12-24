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

  const todaySession = useMemo(() => {
    const todayMatches = sessions.filter(
      (s) => s.date === effectiveToday && s.status !== 'cancelled',
    );
    return (
      todayMatches.find((s) => s.status === 'open') ??
      todayMatches[0] ??
      sessions.find((s) => s.status === 'open') ??
      sessions[0] ??
      null
    );
  }, [sessions, effectiveToday]);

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
      />

      <ChambersSection
        chambers={chambers}
        scheduleRules={scheduleRules}
        sessions={sessions}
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

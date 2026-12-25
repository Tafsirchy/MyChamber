'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  CalendarPlus,
  Clock,
  ClockAlert,
  Info,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
  Tv,
} from 'lucide-react';
import type { Holiday } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge, SessionStatusBadge } from '../booking-mode-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  formatTime12h,
  getDhakaTodayDate,
} from '../formatters';
import type { PublicChamber, PublicDoctor, PublicSession } from '../types';

export interface HeroSectionProps {
  doctor: PublicDoctor;
  chambers?: PublicChamber[];
  sessions?: PublicSession[];
  todaySession: PublicSession | null;
  todayChamber: PublicChamber | null;
  todayDate?: string;
  holidays: Holiday[];
}

type FeeTab = 'new' | 'follow_up' | 'report';

interface LiveQueuePatch {
  sessionId: string;
  currentSerial: number;
  delayMinutes: number;
  status: PublicSession['status'];
}

function getShortChamberTabLabel(
  chamber: PublicChamber,
  session: PublicSession | null,
  effectiveToday: string,
  locale: 'en' | 'bn',
): string {
  const firstWord = chamber.name[locale].split(/\s+/)[0] ?? chamber.name[locale];
  if (chamber.bookingMode === 'info_only') {
    return firstWord;
  }
  if (session?.date === effectiveToday) {
    return locale === 'bn' ? `${firstWord} · আজ` : `${firstWord} · Today`;
  }
  if (session) {
    const [y, m, d] = session.date.split('-').map(Number);
    if (y && m && d) {
      const weekday = new Intl.DateTimeFormat(
        locale === 'bn' ? 'bn-BD' : 'en-GB',
        { weekday: 'short', timeZone: 'UTC' },
      ).format(new Date(Date.UTC(y, m - 1, d)));
      return `${firstWord} · ${weekday}`;
    }
  }
  return firstWord;
}

/**
 * Option 1: Live Interactive Hero Desk (Cal.com + Oura inspired)
 * Equal-height Doctor Identity panel paired with a single-surface Soft Mint
 * interactive chamber switcher, live SSE serial readout, and Fee Quick-Check.
 */
export function HeroSection({
  doctor,
  chambers,
  sessions,
  todaySession,
  todayChamber,
  todayDate,
  holidays,
}: HeroSectionProps) {
  const { locale, t } = useI18n();
  const portraitSrc = doctor.photoUrl || '/images/demo-doctor-portrait.jpg';
  const effectiveToday = todayDate ?? getDhakaTodayDate();

  const availableChambers = useMemo(() => {
    if (chambers && chambers.length > 0) return chambers;
    return todayChamber ? [todayChamber] : [];
  }, [chambers, todayChamber]);

  const initialChamberId =
    todayChamber?.id ?? availableChambers[0]?.id ?? '';
  const [selectedChamberId, setSelectedChamberId] =
    useState<string>(initialChamberId);
  const [activeFeeTab, setActiveFeeTab] = useState<FeeTab>('new');
  const [showBmdcInfo, setShowBmdcInfo] = useState(false);
  const [livePatches, setLivePatches] = useState<Record<string, LiveQueuePatch>>(
    {},
  );

  // Sync default chamber if parent props resolve differently on SSR/hydration
  useEffect(() => {
    if (
      availableChambers.length > 0 &&
      !availableChambers.some((c) => c.id === selectedChamberId)
    ) {
      setSelectedChamberId(initialChamberId);
    }
  }, [availableChambers, selectedChamberId, initialChamberId]);

  // Live SSE serial updates so advancing the queue in /panel/today updates Home in real time
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    let cancelled = false;

    const refreshLiveQueue = async () => {
      try {
        const res = await fetch('/api/v1/public/queue', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          sessions?: Array<{
            sessionId: string;
            currentSerial: number;
            delayMinutes: number;
            status: PublicSession['status'];
          }>;
        };
        if (!Array.isArray(json.sessions) || cancelled) return;
        const next: Record<string, LiveQueuePatch> = {};
        for (const s of json.sessions) {
          next[s.sessionId] = {
            sessionId: s.sessionId,
            currentSerial: s.currentSerial,
            delayMinutes: s.delayMinutes,
            status: s.status,
          };
        }
        setLivePatches(next);
      } catch {
        // Silent best-effort refresh on homepage teaser
      }
    };

    const source = new EventSource('/api/v1/events/stream');
    const handler = () => {
      void refreshLiveQueue();
    };
    const events = [
      'queue.updated',
      'session.updated',
      'session.delayed',
      'session.cancelled',
      'session.ended',
      'booking.created',
      'booking.cancelled',
    ];
    for (const evt of events) {
      source.addEventListener(evt, handler);
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshLiveQueue();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      for (const evt of events) {
        source.removeEventListener(evt, handler);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      source.close();
    };
  }, []);

  const chamberSessionsMap = useMemo(() => {
    const map = new Map<string, PublicSession | null>();
    const allSessions = sessions ?? (todaySession ? [todaySession] : []);

    for (const chamber of availableChambers) {
      const matching = allSessions.filter(
        (s) => s.chamberId === chamber.id && s.status !== 'cancelled',
      );
      const best =
        matching.find((s) => s.date === effectiveToday && s.status === 'open') ??
        matching.find((s) => s.date === effectiveToday) ??
        matching.find((s) => s.status === 'open') ??
        matching[0] ??
        (todaySession?.chamberId === chamber.id ? todaySession : null);

      if (best) {
        const patch = livePatches[best.id];
        map.set(
          chamber.id,
          patch
            ? {
                ...best,
                currentSerial: patch.currentSerial,
                delayMinutes: patch.delayMinutes,
                status: patch.status,
              }
            : best,
        );
      } else {
        map.set(chamber.id, null);
      }
    }
    return map;
  }, [availableChambers, sessions, todaySession, effectiveToday, livePatches]);

  const activeChamber =
    availableChambers.find((c) => c.id === selectedChamberId) ??
    todayChamber ??
    availableChambers[0] ??
    null;

  const activeSession = activeChamber
    ? (chamberSessionsMap.get(activeChamber.id) ?? null)
    : null;

  const isInfoOnly = activeChamber?.bookingMode === 'info_only';
  const liveCurrentSerial =
    activeSession && activeSession.currentSerial > 0
      ? activeSession.currentSerial
      : 0;
  const onlineSlotsLeft = activeSession
    ? Math.max(0, activeSession.onlineCapacity - activeSession.onlineBooked)
    : 0;
  const fillPct =
    activeSession && activeSession.onlineCapacity > 0
      ? Math.min(
          100,
          Math.max(
            8,
            Math.round(
              (activeSession.onlineBooked / activeSession.onlineCapacity) * 100,
            ),
          ),
        )
      : 0;

  const bookHref =
    activeChamber && activeChamber.bookingMode !== 'info_only'
      ? `/book?chamber=${activeChamber.id}`
      : '/book';

  const feeExplanation = useMemo(() => {
    if (!activeChamber) return '';
    if (activeFeeTab === 'new') {
      return locale === 'bn'
        ? 'সম্পূর্ণ ক্লিনিক্যাল পরীক্ষা, ওষুধ পর্যালোচনা ও পরবর্তী নির্দেশনাসহ।'
        : 'Includes full clinical review, prescription check, and follow-up guidance.';
    }
    if (activeFeeTab === 'follow_up') {
      return locale === 'bn'
        ? `শেষ ভিজিটের ${formatDigits(activeChamber.followUpDays, 'bn')} দিনের মধ্যে হ্রাসকৃত ফলো-আপ ফি প্রযোজ্য।`
        : `Reduced follow-up fee applies within ${activeChamber.followUpDays} days of your last visit.`;
    }
    return locale === 'bn'
      ? `শেষ ভিজিটের ${formatDigits(activeChamber.reportFreeDays, 'bn')} দিনের মধ্যে ল্যাব ও ইসিজি রিপোর্ট দেখানো সম্পূর্ণ ফ্রি।`
      : `ECG and lab report review is free within ${activeChamber.reportFreeDays} days of your last visit.`;
  }, [activeChamber, activeFeeTab, locale]);

  return (
    <>
      {/* Hero + Live Interactive Desk */}
      <section
        aria-labelledby="hero-doctor-name"
        className="grid gap-6 lg:grid-cols-[1.28fr_1fr] lg:items-stretch"
      >
        {/* Left — Crisp White Doctor Identity Panel */}
        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-[180px_1fr] sm:items-start">
              <figure className="mx-auto w-44 shrink-0 sm:mx-0 sm:w-full">
                <div className="aspect-[3/4] overflow-hidden rounded-2xl border border-border bg-muted shadow-xs">
                  <img
                    src={portraitSrc}
                    alt={
                      locale === 'bn'
                        ? `${doctor.name.bn} — চিকিৎসক পোর্ট্রেট`
                        : `${doctor.name.en} portrait`
                    }
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                {doctor.isDemo && (
                  <figcaption className="mt-2 text-center text-xs font-medium text-muted-foreground sm:text-left">
                    {locale === 'bn'
                      ? 'ডেমো চিকিৎসক পোর্ট্রেট'
                      : 'DEMO physician portrait'}
                  </figcaption>
                )}
              </figure>

              <div className="min-w-0 space-y-3">
                <div className="space-y-1.5">
                  <h1
                    id="hero-doctor-name"
                    className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
                  >
                    {doctor.name[locale]}
                  </h1>
                  <p className="text-base font-semibold text-primary">
                    {doctor.specialty[locale]}
                  </p>
                  {doctor.designation && (
                    <p className="text-sm font-medium text-foreground">
                      {doctor.designation[locale]}
                    </p>
                  )}
                  <p className="text-sm text-muted-foreground">
                    {doctor.degrees[locale]}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {doctor.isDemo && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-primary">
                      <ShieldCheck
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden={true}
                      />
                      <span>{locale === 'bn' ? 'ডেমো' : 'DEMO'}</span>
                    </span>
                  )}

                  <button
                    type="button"
                    aria-expanded={showBmdcInfo}
                    onClick={() => setShowBmdcInfo((prev) => !prev)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 font-mono text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
                  >
                    <span>
                      {locale === 'bn'
                        ? `বিএমডিসি: ${doctor.bmdcNo}`
                        : `BMDC: ${doctor.bmdcNo}`}
                    </span>
                    <Info
                      className="h-3.5 w-3.5 shrink-0 text-primary"
                      aria-hidden={true}
                    />
                  </button>

                  {doctor.experienceYears !== undefined && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground tabular-nums">
                      <Stethoscope
                        className="h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden={true}
                      />
                      <span>
                        {locale === 'bn'
                          ? `${formatDigits(doctor.experienceYears, 'bn')} বছরের অভিজ্ঞতা`
                          : `${doctor.experienceYears} years experience`}
                      </span>
                    </span>
                  )}
                </div>

                {showBmdcInfo && (
                  <p
                    role="status"
                    className="mc-stage-enter rounded-xl border border-border bg-muted px-3 py-2 text-xs leading-relaxed text-foreground"
                  >
                    {locale === 'bn'
                      ? 'এটি একটি ডেমো BM&DC নম্বর। আসল ডাক্তারের সাইটে এটি সরাসরি অফিসিয়াল বিএমডিসি যাচাইকরণের সাথে যুক্ত থাকবে।'
                      : 'Demo registration placeholder. On live doctor sites, this pill links directly to official BM&DC verification.'}
                  </p>
                )}
              </div>
            </div>

            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {doctor.bio[locale]}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              href={bookHref}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
            </Link>

            <Link
              href="/schedule"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Calendar
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>{locale === 'bn' ? 'সময়সূচি দেখুন' : 'View Schedule'}</span>
            </Link>

            <Link
              href="/queue"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Tv className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
              <span>{locale === 'bn' ? 'লাইভ কিউ' : 'Live Queue'}</span>
            </Link>
          </div>
        </div>

        {/* Right — Single-Surface Soft Mint Interactive Live Desk (ZERO nested white boxes) */}
        <aside
          aria-labelledby="where-doctor-sits-heading"
          className="flex flex-col rounded-2xl border border-border bg-muted p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="where-doctor-sits-heading"
              className="text-lg font-bold text-foreground sm:text-xl"
            >
              {locale === 'bn'
                ? 'আজ ডাক্তার কোথায় বসছেন'
                : 'Where the Doctor Sits Today'}
            </h2>
            {activeSession && (
              <SessionStatusBadge status={activeSession.status} />
            )}
          </div>

          {/* Interactive Chamber Switcher Pills */}
          {availableChambers.length > 1 && (
            <div
              role="group"
              aria-label={
                locale === 'bn' ? 'চেম্বার নির্বাচন করুন' : 'Select chamber'
              }
              className="mt-4 flex flex-wrap gap-1.5 rounded-full border border-border bg-surface/70 p-1"
            >
              {availableChambers.map((chamber) => {
                const sessionForTab =
                  chamberSessionsMap.get(chamber.id) ?? null;
                const isSelected = activeChamber?.id === chamber.id;
                return (
                  <button
                    key={chamber.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedChamberId(chamber.id)}
                    className={`min-h-[44px] flex-1 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      isSelected
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-foreground hover:bg-surface'
                    }`}
                  >
                    {getShortChamberTabLabel(
                      chamber,
                      sessionForTab,
                      effectiveToday,
                      locale,
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {activeChamber ? (
            <div
              key={activeChamber.id}
              data-testid="hero-live-desk"
              className="mc-stage-enter mt-5 flex flex-1 flex-col"
            >
              {/* Chamber Location & Hours (hairline separated) */}
              <div className="flex flex-wrap items-start justify-between gap-2 border-t border-border pt-4">
                <div className="min-w-0 space-y-1">
                  <p className="text-base font-bold text-foreground">
                    {activeChamber.name[locale]}
                  </p>
                  <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <MapPin
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                      aria-hidden={true}
                    />
                    <span>{activeChamber.address[locale]}</span>
                  </p>
                  {activeSession && (
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs font-medium text-foreground tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden={true}
                        />
                        <span>{formatDateLabel(activeSession.date, locale)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden={true}
                        />
                        <span>
                          {formatTime12h(activeSession.startTime, locale)} –{' '}
                          {formatTime12h(activeSession.endTime, locale)}
                        </span>
                      </span>
                    </p>
                  )}
                </div>
                <BookingModeBadge mode={activeChamber.bookingMode} />
              </div>

              {/* Live Serial Readout OR Info-Only Call Notice */}
              <div className="mt-4 border-t border-border pt-4">
                {isInfoOnly ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                    <p className="max-w-[26ch] text-xs leading-relaxed text-muted-foreground">
                      {locale === 'bn'
                        ? 'এই ক্যাম্পে সরাসরি ফোনের মাধ্যমে সিরিয়াল নেওয়া হয়।'
                        : 'Serials at this camp are managed directly by phone.'}
                    </p>
                    <a
                      href={`tel:${activeChamber.contactPhone}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                      <span>{activeChamber.contactPhone}</span>
                    </a>
                  </div>
                ) : activeSession ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                          <span
                            className={`${
                              liveCurrentSerial > 0
                                ? 'mc-live-dot bg-success'
                                : 'bg-primary/60'
                            } inline-block h-2 w-2 rounded-full`}
                            aria-hidden={true}
                          />
                          <span>
                            {liveCurrentSerial > 0
                              ? t.patient.liveQueueNow
                              : locale === 'bn'
                                ? 'সেশন সময়'
                                : 'Queue Status'}
                          </span>
                        </p>
                        {liveCurrentSerial > 0 ? (
                          <p
                            data-testid="hero-live-serial"
                            className="mt-1 font-mono text-3xl font-bold tabular-nums text-foreground"
                          >
                            #{formatDigits(liveCurrentSerial, locale)}
                          </p>
                        ) : (
                          <p
                            data-testid="hero-live-serial"
                            className="mt-1.5 text-base font-bold leading-snug text-foreground tabular-nums"
                          >
                            {locale === 'bn'
                              ? `শুরু ${formatTime12h(activeSession.startTime, 'bn')}`
                              : `Opens ${formatTime12h(activeSession.startTime, 'en')}`}
                          </p>
                        )}
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                          {locale === 'bn'
                            ? 'অনলাইন বাকি'
                            : 'Online Slots Left'}
                        </p>
                        <p
                          data-testid="hero-slots-left"
                          className="mt-1 font-mono text-3xl font-bold tabular-nums text-foreground"
                        >
                          {formatDigits(onlineSlotsLeft, locale)}
                        </p>
                      </div>
                    </div>

                    {activeSession.onlineCapacity > 0 && (
                      <div
                        className="h-2 w-full overflow-hidden rounded-full bg-surface"
                        aria-hidden={true}
                      >
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{
                            width: `${
                              activeSession.onlineBooked > 0 ? fillPct : 0
                            }%`,
                          }}
                        />
                      </div>
                    )}

                    {activeSession.delayMinutes > 0 && (
                      <div className="flex items-center gap-2 rounded-xl border border-[#D99B26] bg-[var(--warning)] px-3 py-2 text-xs font-semibold text-[var(--foreground)]">
                        <ClockAlert
                          className="h-4 w-4 shrink-0"
                          aria-hidden={true}
                        />
                        <span>
                          {locale === 'bn'
                            ? `আনুমানিক ${formatDigits(activeSession.delayMinutes, 'bn')} মিনিট বিলম্ব চলছে`
                            : `Running approx. ${activeSession.delayMinutes} min behind schedule`}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="py-1 text-sm text-muted-foreground">
                    {t.patient.closedToday}
                  </p>
                )}
              </div>

              {/* Interactive Fee Quick-Check */}
              <div className="mt-auto pt-4">
                <div className="space-y-2.5 border-t border-border pt-4">
                  <p className="text-xs font-semibold text-foreground">
                    {locale === 'bn' ? 'দ্রুত ফি যাচাই' : 'Fee Quick-Check'}
                  </p>
                  <div
                    role="group"
                    aria-label={
                      locale === 'bn' ? 'ফি যাচাই করুন' : 'Quick fee check'
                    }
                    className="flex flex-wrap gap-1.5"
                  >
                    <button
                      type="button"
                      aria-pressed={activeFeeTab === 'new'}
                      onClick={() => setActiveFeeTab('new')}
                      className={`min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        activeFeeTab === 'new'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-surface/80 text-foreground hover:bg-surface'
                      }`}
                    >
                      {locale === 'bn'
                        ? `নতুন · ${formatBdt(activeChamber.fees.new, 'bn')}`
                        : `New · ${formatBdt(activeChamber.fees.new, 'en')}`}
                    </button>
                    <button
                      type="button"
                      aria-pressed={activeFeeTab === 'follow_up'}
                      onClick={() => setActiveFeeTab('follow_up')}
                      className={`min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        activeFeeTab === 'follow_up'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-surface/80 text-foreground hover:bg-surface'
                      }`}
                    >
                      {locale === 'bn'
                        ? `ফলো-আপ · ${formatBdt(activeChamber.fees.followUp, 'bn')}`
                        : `Follow-up · ${formatBdt(activeChamber.fees.followUp, 'en')}`}
                    </button>
                    <button
                      type="button"
                      aria-pressed={activeFeeTab === 'report'}
                      onClick={() => setActiveFeeTab('report')}
                      className={`min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        activeFeeTab === 'report'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-surface/80 text-foreground hover:bg-surface'
                      }`}
                    >
                      {activeChamber.fees.report === 0
                        ? locale === 'bn'
                          ? `রিপোর্ট · ফ্রি (${formatDigits(activeChamber.reportFreeDays, 'bn')} দিন)`
                          : `Report · Free (${activeChamber.reportFreeDays}d)`
                        : locale === 'bn'
                          ? `রিপোর্ট · ${formatBdt(activeChamber.fees.report, 'bn')}`
                          : `Report · ${formatBdt(activeChamber.fees.report, 'en')}`}
                    </button>
                  </div>
                  <p
                    data-testid="hero-fee-explanation"
                    className="text-xs leading-relaxed text-muted-foreground"
                  >
                    {feeExplanation}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              {t.patient.closedToday}
            </p>
          )}
        </aside>
      </section>

      {/* Active Holidays Notice (if any) */}
      {holidays.length > 0 && (
        <section
          aria-label={locale === 'bn' ? 'ছুটির ঘোষণা' : 'Schedule notice'}
          className="rounded-2xl border border-[#D99B26] bg-[var(--warning)] p-4 text-[var(--foreground)]"
        >
          <div className="flex items-start gap-2.5">
            <ClockAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden={true} />
            <div className="space-y-1 text-sm">
              {holidays.map((hol) => (
                <p key={hol.id} className="font-medium">
                  {formatDateLabel(hol.from, locale)} –{' '}
                  {formatDateLabel(hol.to, locale)}: {hol.message[locale]}
                </p>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

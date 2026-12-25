'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Clock,
  ClockAlert,
  Globe,
  Home,
  Maximize2,
  Minimize2,
  Radio,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import type {
  AppointmentStatus,
  Chamber,
  LocalizedText,
  Locale,
  SessionStatus,
} from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { StatusBadge } from '@/components/shared/status-badge';
import { SessionStatusBadge } from '@/components/site/booking-mode-badge';
import {
  formatDateLabel,
  formatDigits,
  formatTime12h,
} from '@/components/site/formatters';

export interface WaitingRoomSerialItem {
  serial: number;
  status: AppointmentStatus;
  isPriority: boolean;
}

export interface WaitingRoomSession {
  sessionId: string;
  chamberId: string;
  chamberName: LocalizedText | null;
  chamberArea: LocalizedText | null;
  date: string;
  startTime: string;
  endTime: string;
  status: SessionStatus;
  delayMinutes: number;
  currentSerial: number;
  waitingSerials: WaitingRoomSerialItem[];
  skippedSerials: number[];
}

export interface WaitingRoomQueueData {
  doctorName: LocalizedText;
  specialty: LocalizedText;
  isDemo: boolean;
  sessions: WaitingRoomSession[];
}

export interface WaitingRoomQueueViewProps {
  initialData: WaitingRoomQueueData;
  chambers: Chamber[];
  selectedChamberId?: string | null;
}

function formatDhakaClock(date: Date, locale: Locale): string {
  const formatted = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Dhaka',
  }).format(date);
  return locale === 'bn' ? formatDigits(formatted, 'bn') : formatted;
}

function shortChamberLabel(chamber: Chamber, locale: Locale): string {
  const firstWord = chamber.name[locale].split(/\s+/)[0];
  return firstWord || chamber.name[locale];
}

/**
 * Zero-scroll Hospital Kiosk Waiting-Room TV Display (/queue):
 * Fits 100% inside 1280x720 / 1920x1080 screens with single top bar,
 * live Dhaka wall clock, fullscreen toggle, integrated Ink Teal Now Serving panel,
 * readable Next Up serial tiles, and slim bottom Skipped + Privacy strip.
 * Strictly displays serial numbers ONLY (never patient names, phones, or reasons).
 */
export function WaitingRoomQueueView({
  initialData,
  chambers,
  selectedChamberId = null,
}: WaitingRoomQueueViewProps) {
  const { locale, toggleLocale } = useI18n();
  const [queueData, setQueueData] = useState<WaitingRoomQueueData>(initialData);
  const [activeChamberId, setActiveChamberId] = useState<string>(
    selectedChamberId ?? '',
  );
  const [sseConnected, setSseConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [clockText, setClockText] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setQueueData(initialData);
  }, [initialData]);

  useEffect(() => {
    setActiveChamberId(selectedChamberId ?? '');
  }, [selectedChamberId]);

  // Hydration-safe live Dhaka clock updating every 15 seconds
  useEffect(() => {
    const updateClock = () => setClockText(formatDhakaClock(new Date(), locale));
    updateClock();
    const timer = window.setInterval(updateClock, 15_000);
    return () => window.clearInterval(timer);
  }, [locale]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const fetchQueue = useCallback(async (chamberIdFilter: string) => {
    setIsRefreshing(true);
    try {
      const qs = chamberIdFilter
        ? `?chamberId=${encodeURIComponent(chamberIdFilter)}`
        : '';
      const response = await fetch(`/api/v1/public/queue${qs}`, {
        cache: 'no-store',
      });
      if (response.ok) {
        const next = (await response.json()) as WaitingRoomQueueData;
        setQueueData(next);
      }
    } catch {
      // Keep existing display state on transient network hiccups
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;

    const qs = activeChamberId
      ? `?chamberId=${encodeURIComponent(activeChamberId)}`
      : '';
    const source = new EventSource(`/api/v1/events/stream${qs}`);

    const handleUpdate = () => {
      void fetchQueue(activeChamberId);
    };

    source.addEventListener('connected', () => setSseConnected(true));
    source.addEventListener('queue.updated', handleUpdate);
    source.addEventListener('session.updated', handleUpdate);
    source.addEventListener('session.delayed', handleUpdate);
    source.addEventListener('session.cancelled', handleUpdate);
    source.addEventListener('session.ended', handleUpdate);
    source.addEventListener('booking.created', handleUpdate);
    source.addEventListener('booking.cancelled', handleUpdate);
    source.onerror = () => setSseConnected(false);

    return () => {
      source.close();
      setSseConnected(false);
    };
  }, [activeChamberId, fetchQueue]);

  function handleSelectChamber(nextChamberId: string) {
    setActiveChamberId(nextChamberId);
    if (typeof window !== 'undefined') {
      const url = nextChamberId
        ? `/queue?chamberId=${encodeURIComponent(nextChamberId)}`
        : '/queue';
      window.history.replaceState(null, '', url);
    }
    void fetchQueue(nextChamberId);
  }

  async function handleToggleFullscreen() {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Ignore fullscreen denials in embedded/restricted browsers
    }
  }

  const displayChambers = chambers.filter(
    (c) => c.active && c.bookingMode !== 'info_only',
  );
  const primarySession = queueData.sessions[0] ?? null;
  const secondarySessions = queueData.sessions.slice(1);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground lg:h-dvh lg:overflow-hidden">
      {/* Single Compact Kiosk Top Bar (~64px) */}
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6 lg:flex-nowrap">
          {/* Left — Identity */}
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <Stethoscope className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg">
                  {queueData.doctorName[locale]}
                </h1>
                {queueData.isDemo ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-primary">
                    <ShieldCheck
                      className="h-3 w-3 shrink-0"
                      aria-hidden={true}
                    />
                    <span>DEMO</span>
                  </span>
                ) : null}
              </div>
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">
                {locale === 'bn'
                  ? 'ওয়েটিং-রুম লাইভ সিরিয়াল ডিসপ্লে'
                  : 'Waiting-Room Live Display'}
              </p>
            </div>
          </div>

          {/* Center — Compact Chamber Switcher */}
          {displayChambers.length > 0 ? (
            <div
              role="group"
              aria-label={
                locale === 'bn' ? 'চেম্বার নির্বাচন' : 'Select chamber'
              }
              className="flex flex-wrap items-center gap-1 rounded-full border border-border bg-muted/70 p-1"
            >
              <button
                type="button"
                onClick={() => handleSelectChamber('')}
                aria-pressed={activeChamberId === ''}
                className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  activeChamberId === ''
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-foreground hover:bg-surface'
                }`}
              >
                {locale === 'bn' ? 'সকল' : 'All'}
              </button>

              {displayChambers.map((chamber) => {
                const isSelected = activeChamberId === chamber.id;
                return (
                  <button
                    key={chamber.id}
                    type="button"
                    onClick={() => handleSelectChamber(chamber.id)}
                    aria-pressed={isSelected}
                    className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      isSelected
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-foreground hover:bg-surface'
                    }`}
                  >
                    {shortChamberLabel(chamber, locale)}
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Right — Live Clock + Utility Controls */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {clockText ? (
              <span
                data-testid="tv-live-clock"
                className="hidden min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 font-mono text-sm font-bold text-foreground tabular-nums md:inline-flex"
              >
                <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                <span>{clockText}</span>
              </span>
            ) : null}

            <span
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                sseConnected
                  ? 'border-[#2E7D4F]/30 bg-[#E8F5EE] text-[var(--success)]'
                  : 'border-border bg-muted text-muted-foreground'
              }`}
            >
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span className="hidden sm:inline">
                {sseConnected
                  ? locale === 'bn'
                    ? 'লাইভ'
                    : 'Live'
                  : locale === 'bn'
                    ? 'সিঙ্ক'
                    : 'Syncing'}
              </span>
            </span>

            <button
              type="button"
              onClick={() => void fetchQueue(activeChamberId)}
              disabled={isRefreshing}
              aria-label={locale === 'bn' ? 'রিফ্রেশ করুন' : 'Refresh queue'}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden={true}
              />
            </button>

            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              aria-label={
                isFullscreen
                  ? locale === 'bn'
                    ? 'ফুলস্ক্রিন বন্ধ করুন'
                    : 'Exit fullscreen'
                  : locale === 'bn'
                    ? 'ফুলস্ক্রিন চালু করুন'
                    : 'Enter fullscreen'
              }
              className="hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:inline-flex"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" aria-hidden={true} />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden={true} />
              )}
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              aria-label={
                locale === 'en' ? 'Switch to Bangla' : 'Switch to English'
              }
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Globe
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>{locale === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            <Link
              href="/"
              aria-label={locale === 'bn' ? 'হোম পেজে যান' : 'Back to Home'}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-muted text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Home className="h-4 w-4" aria-hidden={true} />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Split TV Stage — Fills Remaining Viewport Height */}
      <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-5">
        {!primarySession ? (
          <section className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-border bg-surface p-8 text-center shadow-xs">
            <Clock
              className="h-12 w-12 text-primary"
              aria-hidden={true}
            />
            <h2 className="mt-4 text-2xl font-bold text-foreground">
              {locale === 'bn'
                ? 'এই মুহূর্তে কোনো সক্রিয় সেশন নেই'
                : 'No Active Chamber Session Right Now'}
            </h2>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'পরবর্তী নির্ধারিত সেশনের সময়সূচি দেখতে অনুগ্রহ করে অপেক্ষা করুন অথবা রিসেপশনে যোগাযোগ করুন।'
                : 'Please check the chamber schedule or contact the reception desk for upcoming session times.'}
            </p>
          </section>
        ) : (
          <>
            {/* Slim Delay Banner (renders only when delayed) */}
            {primarySession.delayMinutes > 0 ? (
              <section
                data-testid="tv-delay-banner"
                role="status"
                className="flex shrink-0 items-center justify-center gap-3 rounded-2xl border border-[#D99B26] bg-[var(--warning)] px-5 py-3 text-[var(--foreground)] shadow-xs"
              >
                <ClockAlert
                  className="h-5 w-5 shrink-0"
                  aria-hidden={true}
                />
                <p className="text-sm font-bold sm:text-base">
                  {locale === 'bn'
                    ? `ডাক্তার আনুমানিক ${formatDigits(primarySession.delayMinutes, 'bn')} মিনিট দেরিতে আসছেন`
                    : `Doctor is running ~${primarySession.delayMinutes} min late`}
                </p>
              </section>
            ) : null}

            {/* Primary TV Grid: Ink Teal Focal Panel + Large Next Up Serial Tiles */}
            <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-12 lg:gap-5">
              {/* Left — Now Serving + Integrated Chamber Context */}
              <section className="flex flex-col justify-between rounded-2xl bg-foreground p-6 text-white shadow-sm sm:p-8 lg:col-span-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <h2 className="truncate text-lg font-bold text-white sm:text-xl">
                      {primarySession.chamberName?.[locale] ??
                        (locale === 'bn' ? 'চেম্বার সেশন' : 'Chamber Session')}
                    </h2>
                    <p className="text-xs text-[#CBE0DD] sm:text-sm tabular-nums">
                      {primarySession.chamberArea
                        ? `${primarySession.chamberArea[locale]} · `
                        : ''}
                      {formatDateLabel(primarySession.date, locale)} ·{' '}
                      {formatTime12h(primarySession.startTime, locale)} –{' '}
                      {formatTime12h(primarySession.endTime, locale)}
                    </p>
                  </div>
                  <SessionStatusBadge
                    status={primarySession.status}
                    locale={locale}
                  />
                </div>

                <div className="my-6 flex flex-col items-center justify-center text-center">
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-sm font-semibold text-white">
                    <span
                      className={`${
                        primarySession.currentSerial > 0
                          ? 'mc-live-dot bg-[#86D9A5]'
                          : 'bg-[#CBE0DD]'
                      } inline-block h-2 w-2 rounded-full`}
                      aria-hidden={true}
                    />
                    <span>
                      {primarySession.currentSerial > 0
                        ? locale === 'bn'
                          ? 'এখন দেখা হচ্ছে'
                          : 'Now Serving'
                        : locale === 'bn'
                          ? 'সেশন প্রস্তুতি'
                          : 'Queue Status'}
                    </span>
                  </span>

                  <p
                    data-testid="tv-now-serving-serial"
                    className={`mt-5 font-bold tracking-tight tabular-nums ${
                      primarySession.currentSerial > 0
                        ? 'font-mono text-7xl sm:text-8xl lg:text-9xl'
                        : 'text-3xl sm:text-4xl lg:text-5xl'
                    }`}
                  >
                    {primarySession.currentSerial > 0
                      ? `#${formatDigits(primarySession.currentSerial, locale)}`
                      : locale === 'bn'
                        ? `শুরু ${formatTime12h(primarySession.startTime, 'bn')}`
                        : `Starts ${formatTime12h(primarySession.startTime, 'en')}`}
                  </p>
                </div>

                <p className="border-t border-white/15 pt-4 text-center text-xs text-[#CBE0DD] sm:text-sm">
                  {primarySession.currentSerial > 0
                    ? locale === 'bn'
                      ? 'আপনার সিরিয়াল ডাকা হলে অনুগ্রহ করে পরামর্শ কক্ষে প্রবেশ করুন'
                      : 'Please enter the consultation room when your serial is called'
                    : locale === 'bn'
                      ? 'ডাক্তার বসলে সিরিয়াল নম্বর এখানে লাইভ দেখা যাবে'
                      : 'Live serial numbers will appear here once the session begins'}
                </p>
              </section>

              {/* Right — Next Up Serials Grid + Optional Secondary Sessions */}
              <section
                data-testid="tv-waiting-serials"
                className="flex min-h-0 flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6 lg:col-span-7"
              >
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
                    <h3 className="text-lg font-bold text-foreground sm:text-xl">
                      {locale === 'bn' ? 'পরবর্তী সিরিয়ালসমূহ' : 'Next Up Serials'}
                    </h3>
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold tabular-nums text-primary sm:text-sm">
                      {locale === 'bn'
                        ? `অপেক্ষমাণ: ${formatDigits(primarySession.waitingSerials.length, 'bn')}`
                        : `Waiting: ${primarySession.waitingSerials.length}`}
                    </span>
                  </div>

                  {primarySession.waitingSerials.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-xl py-10 text-center">
                      <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-primary">
                        <Clock className="h-6 w-6" aria-hidden={true} />
                      </span>
                      <p className="mt-3 text-base font-bold text-foreground">
                        {locale === 'bn'
                          ? 'বর্তমানে কোনো সিরিয়াল অপেক্ষমাণ নেই'
                          : 'No serials currently waiting in queue'}
                      </p>
                      <p className="mt-1 max-w-sm text-xs text-muted-foreground sm:text-sm">
                        {locale === 'bn'
                          ? 'আসার পর আপনার এসএমএস ট্র্যাকিং লিংক বা রিসেপশন ডেস্কে চেক-ইন করুন।'
                          : 'Please check in at the reception desk upon arrival to join the queue.'}
                      </p>
                    </div>
                  ) : (
                    <ul className="mt-4 grid grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
                      {primarySession.waitingSerials.map((item) => {
                        const isArrived = item.status === 'arrived';
                        return (
                          <li
                            key={item.serial}
                            className={`flex flex-col items-center justify-center rounded-2xl border p-4 text-center ${
                              isArrived
                                ? 'border-primary/40 bg-muted'
                                : 'border-border bg-background'
                            }`}
                          >
                            <span className="font-mono text-4xl font-bold tabular-nums text-foreground">
                              #{formatDigits(item.serial, locale)}
                            </span>
                            <StatusBadge
                              status={item.status}
                              locale={locale}
                              className="mt-2"
                            />
                            {item.isPriority ? (
                              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#D99B26] bg-[var(--warning)] px-2 py-0.5 text-[11px] font-semibold text-[var(--foreground)]">
                                <AlertCircle
                                  className="h-3 w-3 shrink-0"
                                  aria-hidden={true}
                                />
                                <span>
                                  {locale === 'bn' ? 'জরুরি' : 'Priority'}
                                </span>
                              </span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {secondarySessions.length > 0 ? (
                  <div className="shrink-0 space-y-2 border-t border-border pt-3.5">
                    <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      {locale === 'bn'
                        ? 'আজকের অন্যান্য সেশন'
                        : 'Other Sessions Today'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {secondarySessions.map((session) => (
                        <div
                          key={session.sessionId}
                          className="flex flex-1 min-w-[200px] items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-foreground">
                              {session.chamberName?.[locale] ?? session.chamberId}
                            </p>
                            <p className="text-muted-foreground tabular-nums">
                              {formatTime12h(session.startTime, locale)} –{' '}
                              {formatTime12h(session.endTime, locale)}
                            </p>
                          </div>
                          <span className="font-mono text-base font-bold tabular-nums text-primary">
                            {session.currentSerial > 0
                              ? `#${formatDigits(session.currentSerial, locale)}`
                              : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>
            </div>
          </>
        )}
      </main>

      {/* Slim Bottom Strip — Skipped Serials + Privacy Notice */}
      <footer className="shrink-0 border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div
            data-testid="tv-skipped-serials"
            className="flex flex-wrap items-center gap-2"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D99B26] bg-[var(--warning)] px-3 py-1 text-xs font-semibold text-[var(--foreground)]">
              <ClockAlert className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'স্কিপ করা:' : 'Skipped:'}
              </span>
            </span>

            {!primarySession || primarySession.skippedSerials.length === 0 ? (
              <span className="text-xs font-medium text-muted-foreground">
                {locale === 'bn' ? 'নেই' : 'None'}
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {primarySession.skippedSerials.map((serial) => (
                  <span
                    key={serial}
                    className="inline-flex items-center rounded-lg border border-[#D99B26] bg-[var(--warning)] px-2.5 py-0.5 font-mono text-sm font-bold tabular-nums text-[var(--foreground)]"
                  >
                    #{formatDigits(serial, locale)}
                  </span>
                ))}
                <span className="ml-1 hidden text-xs text-muted-foreground sm:inline">
                  {locale === 'bn'
                    ? 'উপস্থিত হলে সহকারীকে জানান'
                    : 'Please check in with the assistant'}
                </span>
              </div>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            {locale === 'bn'
              ? 'গোপনীয়তা রক্ষায় শুধুমাত্র সিরিয়াল নম্বর প্রদর্শিত হয়।'
              : 'For patient privacy, serial numbers only — never names or phone numbers.'}
          </p>
        </div>
      </footer>
    </div>
  );
}

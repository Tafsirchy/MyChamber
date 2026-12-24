'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Clock,
  ClockAlert,
  Globe,
  Radio,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import type {
  AppointmentStatus,
  Chamber,
  LocalizedText,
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

/**
 * High-contrast, distraction-free Waiting-Room TV Display showing serial numbers ONLY
 * (never patient names, phones, ages, or reasons) with live SSE updates and chamber filtering.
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

  useEffect(() => {
    setQueueData(initialData);
  }, [initialData]);

  useEffect(() => {
    setActiveChamberId(selectedChamberId ?? '');
  }, [selectedChamberId]);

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
      // Keep existing screen state smoothly on transient network interruption
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      return;
    }

    const qs = activeChamberId
      ? `?chamberId=${encodeURIComponent(activeChamberId)}`
      : '';
    const source = new EventSource(`/api/v1/events/stream${qs}`);

    const handleUpdate = () => {
      void fetchQueue(activeChamberId);
    };

    source.addEventListener('connected', () => {
      setSseConnected(true);
    });
    source.addEventListener('queue.updated', handleUpdate);
    source.addEventListener('session.updated', handleUpdate);
    source.addEventListener('session.delayed', handleUpdate);
    source.addEventListener('session.cancelled', handleUpdate);
    source.addEventListener('session.ended', handleUpdate);
    source.addEventListener('booking.created', handleUpdate);
    source.addEventListener('booking.cancelled', handleUpdate);

    source.onerror = () => {
      setSseConnected(false);
    };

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

  const displayChambers = chambers.filter(
    (c) => c.active && c.bookingMode !== 'info_only',
  );
  const primarySession = queueData.sessions[0] ?? null;
  const secondarySessions = queueData.sessions.slice(1);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Compact TV Top Bar */}
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <Stethoscope className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-bold tracking-tight text-foreground sm:text-xl">
                  {queueData.doctorName[locale]}
                </h1>
                {queueData.isDemo ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold text-primary">
                    <ShieldCheck
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden={true}
                    />
                    <span>DEMO</span>
                  </span>
                ) : null}
              </div>
              <p className="truncate text-xs text-muted-foreground sm:text-sm">
                {queueData.specialty[locale]} ·{' '}
                {locale === 'bn'
                  ? 'ওয়েটিং-রুম লাইভ সিরিয়াল ডিসপ্লে'
                  : 'Waiting-Room Live Serial Display'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
                sseConnected
                  ? 'border-[#2E7D4F]/30 bg-[#E8F5EE] text-[var(--success)]'
                  : 'border-border bg-muted text-muted-foreground'
              }`}
            >
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>
                {sseConnected
                  ? locale === 'bn'
                    ? 'লাইভ সংযুক্ত'
                    : 'Live'
                  : locale === 'bn'
                    ? 'সিঙ্ক হচ্ছে'
                    : 'Syncing'}
              </span>
            </span>

            <button
              type="button"
              onClick={() => void fetchQueue(activeChamberId)}
              disabled={isRefreshing}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden={true}
              />
              <span>{locale === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              aria-label={
                locale === 'en' ? 'Switch to Bangla' : 'Switch to English'
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Globe
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>{locale === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'হোম' : 'Home'}</span>
            </Link>
          </div>
        </div>

        {/* Chamber Selector Bar */}
        {displayChambers.length > 0 ? (
          <div className="border-t border-border bg-muted/50">
            <div
              role="group"
              aria-label={
                locale === 'bn' ? 'চেম্বার নির্বাচন' : 'Select chamber'
              }
              className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-2.5 sm:px-6"
            >
              <button
                type="button"
                onClick={() => handleSelectChamber('')}
                aria-pressed={activeChamberId === ''}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  activeChamberId === ''
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface text-foreground hover:bg-muted'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                <span>
                  {locale === 'bn' ? 'সকল চেম্বার' : 'All Chambers'}
                </span>
              </button>

              {displayChambers.map((chamber) => {
                const isSelected = activeChamberId === chamber.id;
                return (
                  <button
                    key={chamber.id}
                    type="button"
                    onClick={() => handleSelectChamber(chamber.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-surface text-foreground hover:bg-muted'
                    }`}
                  >
                    <Building2
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden={true}
                    />
                    <span>{chamber.name[locale]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {!primarySession ? (
          <section className="rounded-2xl border border-border bg-surface p-8 text-center shadow-xs">
            <Clock
              className="mx-auto h-10 w-10 text-primary"
              aria-hidden={true}
            />
            <h2 className="mt-3 text-xl font-bold text-foreground">
              {locale === 'bn'
                ? 'এই মুহূর্তে কোনো সক্রিয় সেশন নেই'
                : 'No Active Chamber Session Right Now'}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'পরবর্তী নির্ধারিত সেশনের সময়সূচি দেখতে অনুগ্রহ করে অপেক্ষা করুন অথবা রিসেপশনে যোগাযোগ করুন।'
                : 'Please check the chamber schedule or contact the reception desk for upcoming session times.'}
            </p>
          </section>
        ) : (
          <div className="space-y-6">
            {/* Chamber & Session Info Header */}
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-foreground sm:text-2xl">
                  {primarySession.chamberName?.[locale] ??
                    (locale === 'bn' ? 'চেম্বার সেশন' : 'Chamber Session')}
                </h2>
                <p className="text-sm text-muted-foreground">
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
            </section>

            {/* Delay Banner */}
            {primarySession.delayMinutes > 0 ? (
              <section
                data-testid="tv-delay-banner"
                role="status"
                className="flex items-center gap-3 rounded-2xl border border-[#D99B26] bg-[var(--warning)] px-5 py-4 text-[var(--foreground)] shadow-xs"
              >
                <ClockAlert
                  className="h-6 w-6 shrink-0"
                  aria-hidden={true}
                />
                <p className="text-base font-bold sm:text-lg">
                  {locale === 'bn'
                    ? `ডাক্তার আনুমানিক ${formatDigits(primarySession.delayMinutes, 'bn')} মিনিট দেরিতে আসছেন`
                    : `Doctor is running ~${primarySession.delayMinutes} min late`}
                </p>
              </section>
            ) : null}

            {/* Primary TV Grid: Now Serving + Next Up */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Now Serving Focal Card */}
              <section className="flex flex-col items-center justify-center rounded-2xl border-2 border-primary bg-foreground p-8 text-center text-white shadow-sm lg:col-span-5">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-sm font-semibold">
                  <Stethoscope className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>
                    {locale === 'bn' ? 'এখন দেখা হচ্ছে' : 'Now Serving'}
                  </span>
                </span>
                <p
                  data-testid="tv-now-serving-serial"
                  className="mt-5 font-mono text-7xl font-bold tracking-tight tabular-nums sm:text-8xl"
                >
                  {primarySession.currentSerial > 0
                    ? `#${formatDigits(primarySession.currentSerial, locale)}`
                    : '—'}
                </p>
                <p className="mt-4 text-sm text-white/80">
                  {locale === 'bn'
                    ? 'আপনার সিরিয়াল ডাকা হলে অনুগ্রহ করে ভেতরে প্রবেশ করুন'
                    : 'Please enter the consultation room when your serial is called'}
                </p>
              </section>

              {/* Waiting Serials */}
              <section
                data-testid="tv-waiting-serials"
                className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-xs lg:col-span-7"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-foreground sm:text-xl">
                      {locale === 'bn' ? 'পরবর্তী সিরিয়ালসমূহ' : 'Next Up Serials'}
                    </h3>
                    <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold tabular-nums text-primary">
                      {locale === 'bn'
                        ? `অপেক্ষমাণ: ${formatDigits(primarySession.waitingSerials.length, 'bn')}`
                        : `Waiting: ${primarySession.waitingSerials.length}`}
                    </span>
                  </div>

                  {primarySession.waitingSerials.length === 0 ? (
                    <p className="mt-6 rounded-xl border border-dashed border-border bg-background p-6 text-center text-sm text-muted-foreground">
                      {locale === 'bn'
                        ? 'বর্তমানে কোনো সিরিয়াল অপেক্ষমাণ নেই।'
                        : 'No serials currently waiting in queue.'}
                    </p>
                  ) : (
                    <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                      {primarySession.waitingSerials.map((item) => {
                        const isArrived = item.status === 'arrived';
                        return (
                          <li
                            key={item.serial}
                            className={`flex flex-col items-center justify-center rounded-xl border p-4 text-center ${
                              isArrived
                                ? 'border-primary/40 bg-muted'
                                : 'border-border bg-background'
                            }`}
                          >
                            <span className="font-mono text-3xl font-bold tabular-nums text-foreground">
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
              </section>
            </div>

            {/* Skipped Serials */}
            <section
              data-testid="tv-skipped-serials"
              className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D99B26] bg-[var(--warning)] px-3 py-1 text-xs font-semibold text-[var(--foreground)]">
                    <ClockAlert
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden={true}
                    />
                    <span>
                      {locale === 'bn' ? 'স্কিপ করা সিরিয়াল' : 'Skipped Serials'}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {locale === 'bn'
                      ? 'উপস্থিত হলে অনুগ্রহ করে সহকারীকে জানান'
                      : 'Please check in with the desk assistant upon arrival'}
                  </span>
                </div>
                <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                  {locale === 'bn'
                    ? `মোট: ${formatDigits(primarySession.skippedSerials.length, 'bn')}`
                    : `Total: ${primarySession.skippedSerials.length}`}
                </span>
              </div>

              {primarySession.skippedSerials.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  {locale === 'bn'
                    ? 'কোনো স্কিপ করা সিরিয়াল নেই।'
                    : 'No skipped serials.'}
                </p>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2.5">
                  {primarySession.skippedSerials.map((serial) => (
                    <span
                      key={serial}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D99B26] bg-[var(--warning)] px-4 py-2 font-mono text-xl font-bold tabular-nums text-[var(--foreground)]"
                    >
                      <ClockAlert
                        className="h-4 w-4 shrink-0"
                        aria-hidden={true}
                      />
                      <span>#{formatDigits(serial, locale)}</span>
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Secondary Sessions (when All Chambers selected and multiple sessions exist today) */}
            {secondarySessions.length > 0 ? (
              <section className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-xs">
                <h3 className="text-base font-bold text-foreground">
                  {locale === 'bn' ? 'আজকের অন্যান্য সেশন' : 'Other Sessions Today'}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {secondarySessions.map((session) => (
                    <div
                      key={session.sessionId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-4"
                    >
                      <div>
                        <p className="text-sm font-bold text-foreground">
                          {session.chamberName?.[locale] ?? session.chamberId}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatTime12h(session.startTime, locale)} –{' '}
                          {formatTime12h(session.endTime, locale)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-lg font-bold tabular-nums text-primary">
                          {session.currentSerial > 0
                            ? `#${formatDigits(session.currentSerial, locale)}`
                            : '—'}
                        </span>
                        <SessionStatusBadge
                          status={session.status}
                          locale={locale}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}

        {/* Privacy Notice Footer */}
        <footer className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-center text-xs text-muted-foreground">
          {locale === 'bn'
            ? 'রোগীর গোপনীয়তা রক্ষায় ওয়েটিং-রুম স্ক্রিনে শুধুমাত্র সিরিয়াল নম্বর প্রদর্শিত হয়।'
            : 'For patient privacy, only serial numbers are shown on the waiting-room display.'}
        </footer>
      </main>
    </div>
  );
}

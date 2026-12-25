'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ClockAlert,
  ExternalLink,
  Info,
  MapPin,
  Phone,
} from 'lucide-react';
import type { Locale } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge, SessionStatusBadge } from './booking-mode-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  formatTime12h,
  getDhakaTodayDate,
  groupScheduleRules,
} from './formatters';
import type { PublicSession, PublicSiteData } from './types';

type DateWindow = '7d' | '14d' | '30d';

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

function splitDateTile(
  isoDate: string,
  locale: Locale,
): { weekday: string; day: string; month: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    return { weekday: '', day: isoDate, month: '' };
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  const tag = locale === 'bn' ? 'bn-BD' : 'en-GB';
  return {
    weekday: new Intl.DateTimeFormat(tag, {
      weekday: 'short',
      timeZone: 'UTC',
    }).format(dt),
    day: formatDigits(d, locale),
    month: new Intl.DateTimeFormat(tag, {
      month: 'short',
      timeZone: 'UTC',
    }).format(dt),
  };
}

/**
 * International Cal.com-style multi-chamber Schedule & Chronological Agenda (/schedule):
 * - Single-surface flattened Weekly Chamber Hours cards (day chips, aligned baselines)
 * - Chronological Date-Window Agenda (7d / 14d / 30d) replacing the 18-card wall
 * - Grouping by horizon (This Week / Next Week / Later)
 * - Strictly 1 Warm Coral CTA and zero nested boxes
 */
export function ScheduleView({
  data,
  initialChamberId = 'all',
  todayDate,
}: {
  data: PublicSiteData;
  initialChamberId?: string;
  todayDate?: string;
}) {
  const { locale, t } = useI18n();
  const effectiveToday = todayDate ?? getDhakaTodayDate();

  const [selectedChamberId, setSelectedChamberId] = useState<string>(() =>
    data.chambers.some((c) => c.id === initialChamberId)
      ? initialChamberId
      : 'all',
  );
  const [dateWindow, setDateWindow] = useState<DateWindow>('14d');

  const chamberMap = useMemo(
    () => new Map(data.chambers.map((c) => [c.id, c])),
    [data.chambers],
  );

  const visibleChambers = useMemo(
    () =>
      selectedChamberId === 'all'
        ? data.chambers
        : data.chambers.filter((c) => c.id === selectedChamberId),
    [data.chambers, selectedChamberId],
  );

  const windowDays = dateWindow === '7d' ? 7 : dateWindow === '14d' ? 14 : 30;
  const maxDate = useMemo(
    () => addDaysIso(effectiveToday, windowDays),
    [effectiveToday, windowDays],
  );

  const sortedUpcomingSessions = useMemo(
    () =>
      data.sessions
        .filter(
          (s) =>
            s.date >= effectiveToday &&
            s.date <= maxDate &&
            (selectedChamberId === 'all' || s.chamberId === selectedChamberId),
        )
        .sort((a, b) => {
          const dateCmp = a.date.localeCompare(b.date);
          return dateCmp !== 0 ? dateCmp : a.startTime.localeCompare(b.startTime);
        }),
    [data.sessions, effectiveToday, maxDate, selectedChamberId],
  );

  const groupedAgenda = useMemo(() => {
    const groups: Array<{
      id: 'this_week' | 'next_week' | 'later';
      label: string;
      sessions: PublicSession[];
    }> = [
      {
        id: 'this_week',
        label: locale === 'bn' ? 'এই সপ্তাহ (আগামী ৭ দিন)' : 'This Week',
        sessions: [],
      },
      {
        id: 'next_week',
        label: locale === 'bn' ? 'পরের সপ্তাহ' : 'Next Week',
        sessions: [],
      },
      {
        id: 'later',
        label: locale === 'bn' ? 'পরবর্তী সেশনসমূহ' : 'Later This Month',
        sessions: [],
      },
    ];

    for (const session of sortedUpcomingSessions) {
      const daysAhead = diffDaysIso(effectiveToday, session.date);
      if (daysAhead <= 6) {
        groups[0]!.sessions.push(session);
      } else if (daysAhead <= 13) {
        groups[1]!.sessions.push(session);
      } else {
        groups[2]!.sessions.push(session);
      }
    }

    return groups.filter((g) => g.sessions.length > 0);
  }, [sortedUpcomingSessions, effectiveToday, locale]);

  const weeklyGridClass =
    visibleChambers.length === 1
      ? 'grid-cols-1 max-w-xl'
      : visibleChambers.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-3';

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-6 sm:py-10">
      {/* Band 1 — Header + Area/Chamber Filter + Coral CTA */}
      <section aria-labelledby="schedule-page-title" className="space-y-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <h1
              id="schedule-page-title"
              className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-[34px]"
            >
              {t.patient.chambersTitle}
            </h1>
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? 'এলাকা বা চেম্বার অনুযায়ী সাপ্তাহিক সময়সূচি, ফি ও আগামী ৩০ দিনের সেশন দেখুন।'
                : 'Filter weekly hours, booking modes, and upcoming sessions by chamber or area.'}
            </p>
          </div>
          <Link
            href="/book"
            className="inline-flex min-h-[44px] w-fit items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
          </Link>
        </div>

        {/* Concise Area / Chamber Filter Pills */}
        <div
          role="group"
          aria-label={
            locale === 'bn'
              ? 'চেম্বার ও এলাকা ফিল্টার'
              : 'Filter by area or chamber'
          }
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            aria-pressed={selectedChamberId === 'all'}
            onClick={() => setSelectedChamberId('all')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm ${
              selectedChamberId === 'all'
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-surface text-foreground hover:border-primary/40 hover:bg-muted'
            }`}
          >
            <span>
              {locale === 'bn' ? 'সব চেম্বার' : 'All Chambers'}
            </span>
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none tabular-nums ${
                selectedChamberId === 'all'
                  ? 'bg-white/20 text-primary-foreground'
                  : 'bg-muted text-primary'
              }`}
            >
              {formatDigits(data.chambers.length, locale)}
            </span>
          </button>

          {data.chambers.map((chamber) => {
            const active = selectedChamberId === chamber.id;
            return (
              <button
                key={chamber.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedChamberId(chamber.id)}
                className={`inline-flex min-h-[44px] items-center rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface text-foreground hover:border-primary/40 hover:bg-muted'
                }`}
              >
                {chamber.area[locale]} · {chamber.name[locale]}
              </button>
            );
          })}
        </div>
      </section>

      {data.holidays.length > 0 && (
        <section
          aria-label={locale === 'bn' ? 'ছুটির ঘোষণা' : 'Upcoming leave'}
          className="rounded-2xl border border-[#D99B26] bg-[var(--warning)] p-4 text-[var(--foreground)]"
        >
          <div className="flex items-start gap-2.5 text-sm">
            <ClockAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
            <div className="space-y-1">
              {data.holidays.map((hol) => (
                <p key={hol.id} className="font-medium">
                  {formatDateLabel(hol.from, locale)} –{' '}
                  {formatDateLabel(hol.to, locale)}: {hol.message[locale]}
                </p>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Band 2 — Flattened Weekly Chamber Hours (zero nested boxes, aligned baselines) */}
      <section aria-labelledby="weekly-rules-heading" className="space-y-4">
        <h2
          id="weekly-rules-heading"
          className="text-xl font-bold text-foreground sm:text-2xl"
        >
          {locale === 'bn' ? 'সাপ্তাহিক চেম্বার সময়সূচি' : 'Weekly Chamber Hours'}
        </h2>

        <div className={`grid gap-4 ${weeklyGridClass}`}>
          {visibleChambers.map((chamber) => {
            const rules = data.scheduleRules.filter(
              (r) => r.chamberId === chamber.id,
            );
            const groupedSchedules = groupScheduleRules(rules, locale);

            return (
              <article
                key={chamber.id}
                className="flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
              >
                {/* Fixed-slot header: title above badge on every card */}
                <div className="space-y-2">
                  <div className="space-y-0.5">
                    <h3 className="text-lg font-bold leading-snug text-foreground">
                      {chamber.name[locale]}
                    </h3>
                    <p className="text-xs font-medium text-primary">
                      {chamber.area[locale]}
                    </p>
                  </div>
                  <div>
                    <BookingModeBadge mode={chamber.bookingMode} />
                  </div>
                </div>

                {/* Address locked to consistent height */}
                <p className="mt-3 flex min-h-[40px] items-start gap-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden={true}
                  />
                  <span>{chamber.address[locale]}</span>
                </p>

                {/* Hairline-separated Day Chips + Single Time Range */}
                <div className="mt-4 flex min-h-[68px] flex-col justify-center space-y-2 border-t border-border pt-4">
                  {groupedSchedules.map((group) => (
                    <div key={group.key} className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {group.dayLabels.map((label) => (
                          <span
                            key={label}
                            className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-primary"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                      <p className="flex items-center gap-1.5 text-xs font-medium text-foreground tabular-nums">
                        <Clock
                          className="h-3.5 w-3.5 shrink-0 text-primary"
                          aria-hidden={true}
                        />
                        <span>{group.timeRange}</span>
                      </p>
                    </div>
                  ))}
                </div>

                <p className="mt-3 min-h-[34px] text-xs leading-relaxed text-muted-foreground">
                  {chamber.bookingMode === 'full'
                    ? locale === 'bn'
                      ? 'অনলাইন ও সরাসরি ওয়াক-ইন উভয় সিরিয়াল চালু।'
                      : 'Online serials and chamber walk-in serials both managed here.'
                    : chamber.bookingMode === 'quota'
                      ? locale === 'bn'
                        ? 'নির্ধারিত অনলাইন কোটা; ওয়াক-ইন ডায়াগনস্টিক ডেস্কে।'
                        : 'Fixed online quota; walk-ins handled at diagnostic desk.'
                      : locale === 'bn'
                        ? 'শুধুমাত্র সময়সূচি ও ফোন তথ্য; অনলাইন বুকিং বন্ধ।'
                        : 'Schedule and helpline details only; online booking disabled.'}
                </p>

                {/* Uniform Bottom Action Row (no wrapping mismatch) */}
                <div className="mt-auto pt-4">
                  <div className="space-y-3 border-t border-border pt-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        {t.patient.newVisitFee}
                      </span>
                      <span className="text-sm font-bold text-foreground tabular-nums">
                        {formatBdt(chamber.fees.new, locale)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`tel:${chamber.contactPhone}`}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-muted px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
                      >
                        <Phone
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden={true}
                        />
                        <span>{chamber.contactPhone}</span>
                      </a>
                      {chamber.mapUrl && (
                        <a
                          href={chamber.mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden={true} />
                          <span>{locale === 'bn' ? 'ম্যাপ' : 'Map'}</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Band 3 — Chronological Hairline Agenda (replaces 18-card wall) */}
      <section aria-labelledby="upcoming-sessions-heading" className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h2
              id="upcoming-sessions-heading"
              className="text-xl font-bold text-foreground sm:text-2xl"
            >
              {locale === 'bn'
                ? 'আসন্ন চেম্বার সেশন'
                : 'Upcoming Chamber Agenda'}
            </h2>
            <p className="text-sm text-muted-foreground tabular-nums">
              {locale === 'bn'
                ? `${formatDigits(sortedUpcomingSessions.length, 'bn')}টি আসন্ন সেশন দেখানো হচ্ছে`
                : `Showing ${sortedUpcomingSessions.length} upcoming sessions`}
            </p>
          </div>

          <div
            role="group"
            aria-label={
              locale === 'bn' ? 'তারিখের সীমা' : 'Select upcoming date window'
            }
            className="inline-flex w-fit items-center gap-1 rounded-full border border-border bg-surface p-1"
          >
            {(
              [
                { id: '7d' as const, en: '7 Days', bn: '৭ দিন' },
                { id: '14d' as const, en: '14 Days', bn: '১৪ দিন' },
                { id: '30d' as const, en: '30 Days', bn: '৩০ দিন' },
              ] as const
            ).map((opt) => {
              const active = dateWindow === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDateWindow(opt.id)}
                  className={`min-h-[44px] rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    active
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-foreground hover:bg-muted'
                  }`}
                >
                  {locale === 'bn' ? opt.bn : opt.en}
                </button>
              );
            })}
          </div>
        </div>

        {groupedAgenda.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface p-8 text-center">
            <p className="text-sm text-muted-foreground">{t.common.noResults}</p>
            {dateWindow !== '30d' && (
              <button
                type="button"
                onClick={() => setDateWindow('30d')}
                className="mt-3 inline-flex min-h-[44px] items-center rounded-xl border border-border bg-muted px-4 py-2 text-xs font-semibold text-primary hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {locale === 'bn' ? 'আগামী ৩০ দিন দেখুন' : 'View next 30 days'}
              </button>
            )}
          </div>
        ) : (
          <div data-testid="schedule-agenda-list" className="space-y-6">
            {groupedAgenda.map((group) => (
              <div key={group.id} className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {group.label}
                </h3>

                <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
                  {group.sessions.map((session) => {
                    const chamber = chamberMap.get(session.chamberId);
                    if (!chamber) return null;

                    const isToday = session.date === effectiveToday;
                    const isInfoOnly = chamber.bookingMode === 'info_only';
                    const onlineRemaining = Math.max(
                      0,
                      session.onlineCapacity - session.onlineBooked,
                    );
                    const isBookable =
                      !isInfoOnly &&
                      session.status === 'open' &&
                      onlineRemaining > 0;
                    const fillPct =
                      session.onlineCapacity > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (session.onlineBooked / session.onlineCapacity) *
                                100,
                            ),
                          )
                        : 0;
                    const dateTile = splitDateTile(session.date, locale);

                    return (
                      <div
                        key={session.id}
                        className="flex flex-col gap-4 p-4 transition-colors hover:bg-muted/35 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                      >
                        <div className="flex min-w-0 items-center gap-4">
                          {/* Crisp Date Tile */}
                          <div
                            className={`flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl border text-center tabular-nums ${
                              isToday
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border bg-muted text-foreground'
                            }`}
                          >
                            <span
                              className={`text-[10px] font-semibold uppercase ${
                                isToday
                                  ? 'text-white/85'
                                  : 'text-muted-foreground'
                              }`}
                            >
                              {dateTile.weekday}
                            </span>
                            <span className="text-xl font-bold leading-tight">
                              {dateTile.day}
                            </span>
                            <span
                              className={`text-[10px] font-semibold uppercase ${
                                isToday
                                  ? 'text-white/85'
                                  : 'text-muted-foreground'
                              }`}
                            >
                              {dateTile.month}
                            </span>
                          </div>

                          {/* Session Details */}
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-bold text-foreground sm:text-base">
                                {chamber.name[locale]}
                              </p>
                              {isToday && (
                                <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-primary">
                                  {locale === 'bn' ? 'আজ' : 'Today'}
                                </span>
                              )}
                              <SessionStatusBadge status={session.status} />
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <MapPin
                                  className="h-3.5 w-3.5 shrink-0 text-primary"
                                  aria-hidden={true}
                                />
                                <span>{chamber.area[locale]}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 font-medium text-foreground tabular-nums">
                                <Clock
                                  className="h-3.5 w-3.5 shrink-0 text-primary"
                                  aria-hidden={true}
                                />
                                <span>
                                  {formatTime12h(session.startTime, locale)} –{' '}
                                  {formatTime12h(session.endTime, locale)}
                                </span>
                              </span>
                            </div>

                            {!isInfoOnly && (
                              <div className="flex items-center gap-2.5 pt-0.5">
                                <div
                                  className="h-1.5 w-24 overflow-hidden rounded-full bg-muted"
                                  aria-hidden={true}
                                >
                                  <div
                                    className={`h-full rounded-full ${
                                      onlineRemaining === 0
                                        ? 'bg-[var(--warning)]'
                                        : 'bg-primary'
                                    }`}
                                    style={{
                                      width: `${
                                        session.onlineBooked > 0
                                          ? Math.max(8, fillPct)
                                          : 0
                                      }%`,
                                    }}
                                  />
                                </div>
                                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                                  {onlineRemaining === 0
                                    ? locale === 'bn'
                                      ? 'অনলাইন কোটা পূর্ণ'
                                      : 'Online quota full'
                                    : locale === 'bn'
                                      ? `অনলাইন বাকি: ${formatDigits(onlineRemaining, 'bn')}`
                                      : `${onlineRemaining} online left`}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Calm Right Action */}
                        <div className="flex shrink-0 items-center justify-end gap-2">
                          {isBookable ? (
                            <Link
                              href={`/book?chamber=${chamber.id}&session=${session.id}`}
                              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-muted px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-auto sm:text-sm"
                            >
                              <span>
                                {locale === 'bn'
                                  ? 'স্লট বাছুন'
                                  : 'Select Slot'}
                              </span>
                              <ArrowRight
                                className="h-4 w-4 shrink-0"
                                aria-hidden={true}
                              />
                            </Link>
                          ) : isInfoOnly ? (
                            <a
                              href={`tel:${chamber.contactPhone}`}
                              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums sm:w-auto"
                            >
                              <Phone
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden={true}
                              />
                              <span>
                                {locale === 'bn'
                                  ? `কল: ${chamber.contactPhone}`
                                  : chamber.contactPhone}
                              </span>
                            </a>
                          ) : (
                            <span className="text-xs font-semibold text-muted-foreground">
                              {locale === 'bn' ? 'বুকিং বন্ধ' : 'Unavailable'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Band 4 — Booking Mode Legend Strip (Zero Coral, distinct phrasing from badge labels) */}
      <section
        aria-label={
          locale === 'bn' ? 'বুকিং পদ্ধতির ব্যাখ্যা' : 'Booking mode guide'
        }
        className="overflow-hidden rounded-2xl border border-border bg-muted"
      >
        <div className="grid divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="flex items-start gap-3 p-5">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-success"
              aria-hidden={true}
            />
            <div className="space-y-1">
              <p className="text-sm font-bold text-foreground">
                {locale === 'bn'
                  ? 'অনলাইন ও ওয়াক-ইন একত্রে'
                  : 'Full Online & Walk-In'}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {locale === 'bn'
                  ? 'অনলাইন সিরিয়াল ও চেম্বারের সরাসরি ওয়াক-ইন একই লাইভ কিউতে পরিচালিত হয়।'
                  : 'Online serials and in-chamber walk-ins share one unified live queue.'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-5">
            <Calendar
              className="mt-0.5 h-5 w-5 shrink-0 text-primary"
              aria-hidden={true}
            />
            <div className="space-y-1">
              <p className="text-sm font-bold text-foreground">
                {locale === 'bn'
                  ? 'নির্ধারিত অনলাইন কোটা'
                  : 'Fixed Online Quota'}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {locale === 'bn'
                  ? 'এখানে শুধু নির্ধারিত অনলাইন কোটা বুক করা যায়; ওয়াক-ইন সিরিয়াল ডায়াগনস্টিক ডেস্কে।'
                  : 'Only the allocated online slots book here; walk-ins register at the host desk.'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-5">
            <Info
              className="mt-0.5 h-5 w-5 shrink-0 text-primary"
              aria-hidden={true}
            />
            <div className="space-y-1">
              <p className="text-sm font-bold text-foreground">
                {locale === 'bn'
                  ? 'শুধু সময়সূচি ও ফোন ডেস্ক'
                  : 'Schedule & Phone Desk Only'}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {locale === 'bn'
                  ? 'মেডিকেল ক্যাম্প বা আউটডোর সেশনে সরাসরি প্রদত্ত নম্বরে ফোন করে সিরিয়াল নিন।'
                  : 'Call the listed chamber number directly for camp or visiting-day serials.'}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

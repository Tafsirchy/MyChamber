'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  CalendarPlus,
  Clock,
  ClockAlert,
  ExternalLink,
  Filter,
  MapPin,
  Phone,
} from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge, SessionStatusBadge } from './booking-mode-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  formatRuleSchedule,
  formatTime12h,
} from './formatters';
import type { PublicSiteData } from './types';

/**
 * Bilingual multi-chamber schedule view with area/chamber filter and booking-mode badges.
 */
export function ScheduleView({
  data,
  initialChamberId = 'all',
}: {
  data: PublicSiteData;
  initialChamberId?: string;
}) {
  const { locale, t } = useI18n();
  const [selectedChamberId, setSelectedChamberId] = useState<string>(() =>
    data.chambers.some((c) => c.id === initialChamberId)
      ? initialChamberId
      : 'all',
  );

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

  const visibleSessions = useMemo(
    () =>
      data.sessions
        .filter(
          (s) =>
            selectedChamberId === 'all' || s.chamberId === selectedChamberId,
        )
        .slice(0, 18),
    [data.sessions, selectedChamberId],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <section aria-labelledby="schedule-page-title" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h1
              id="schedule-page-title"
              className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
            >
              {t.patient.chambersTitle}
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? 'এলাকা বা চেম্বার অনুযায়ী সময়সূচি, ফি ও বুকিং ধরন ফিল্টার করুন।'
                : 'Filter weekly hours, booking modes, and upcoming 30-day sessions by chamber or area.'}
            </p>
          </div>
          <Link
            href="/book"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
          </Link>
        </div>

        {/* Area / Chamber Filter */}
        <div
          role="group"
          aria-label={locale === 'bn' ? 'চেম্বার ও এলাকা ফিল্টার' : 'Filter by area or chamber'}
          className="flex flex-wrap items-center gap-2"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Filter className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
            <span>{t.common.filter}:</span>
          </span>
          <button
            type="button"
            aria-pressed={selectedChamberId === 'all'}
            onClick={() => setSelectedChamberId('all')}
            className={`inline-flex min-h-[44px] items-center rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              selectedChamberId === 'all'
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-surface text-foreground hover:bg-muted'
            }`}
          >
            {locale === 'bn' ? 'সব এলাকা ও চেম্বার' : 'All Areas & Chambers'}
          </button>
          {data.chambers.map((chamber) => {
            const active = selectedChamberId === chamber.id;
            return (
              <button
                key={chamber.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedChamberId(chamber.id)}
                className={`inline-flex min-h-[44px] items-center rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface text-foreground hover:bg-muted'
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

      {/* Chamber Summary Cards */}
      <section aria-labelledby="weekly-rules-heading" className="space-y-4">
        <h2
          id="weekly-rules-heading"
          className="text-xl font-bold text-foreground"
        >
          {locale === 'bn' ? 'সাপ্তাহিক চেম্বার সময়সূচি' : 'Weekly Chamber Hours'}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {visibleChambers.map((chamber) => {
            const rules = data.scheduleRules.filter(
              (r) => r.chamberId === chamber.id,
            );
            return (
              <article
                key={chamber.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-foreground">
                        {chamber.name[locale]}
                      </h3>
                      <p className="text-xs font-medium text-primary">
                        {chamber.area[locale]}
                      </p>
                    </div>
                    <BookingModeBadge mode={chamber.bookingMode} />
                  </div>

                  <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden={true} />
                    <span>{chamber.address[locale]}</span>
                  </p>

                  <div className="space-y-1 rounded-xl border border-border bg-background p-3 text-xs text-foreground">
                    {rules.map((rule) => (
                      <p key={rule.id} className="font-medium">
                        {formatRuleSchedule(rule, locale)}
                      </p>
                    ))}
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {chamber.bookingMode === 'full'
                      ? locale === 'bn'
                        ? 'অনলাইন ও সরাসরি ওয়াক-ইন উভয় সিরিয়াল চালু।'
                        : 'Both online serials and chamber walk-in serials managed here.'
                      : chamber.bookingMode === 'quota'
                        ? locale === 'bn'
                          ? 'শুধুমাত্র নির্ধারিত অনলাইন কোটা বুকিং; ওয়াক-ইন ডায়াগনস্টিক ডেস্কে।'
                          : 'Fixed online quota only; walk-ins handled by diagnostic front desk.'
                        : locale === 'bn'
                          ? 'শুধুমাত্র সময়সূচি ও যোগাযোগ তথ্য; অনলাইন বুকিং বন্ধ।'
                          : 'Schedule & helpline details only; online serial booking is disabled.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                  <span className="font-semibold text-foreground">
                    {t.patient.newVisitFee}: {formatBdt(chamber.fees.new, locale)}
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${chamber.contactPhone}`}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-border bg-muted px-3 py-2 font-semibold text-foreground hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <Phone className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                      <span>{chamber.contactPhone}</span>
                    </a>
                    {chamber.mapUrl && (
                      <a
                        href={chamber.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 font-semibold text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden={true} />
                        <span>{locale === 'bn' ? 'ম্যাপ' : 'Map'}</span>
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Upcoming 30-Day Generated Sessions */}
      <section aria-labelledby="upcoming-sessions-heading" className="space-y-4">
        <h2
          id="upcoming-sessions-heading"
          className="text-xl font-bold text-foreground"
        >
          {locale === 'bn'
            ? 'আগামী ৩০ দিনের সেশন তালিকা'
            : 'Upcoming Chamber Sessions'}
        </h2>

        {visibleSessions.length === 0 ? (
          <p className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted-foreground">
            {t.common.noResults}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleSessions.map((session) => {
              const chamber = chamberMap.get(session.chamberId);
              if (!chamber) return null;
              const onlineRemaining = Math.max(
                0,
                session.onlineCapacity - session.onlineBooked,
              );
              const isBookable =
                chamber.bookingMode !== 'info_only' &&
                session.status === 'open' &&
                onlineRemaining > 0;

              return (
                <div
                  key={session.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-surface p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-foreground">
                          {chamber.name[locale]}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {chamber.area[locale]}
                        </p>
                      </div>
                      <SessionStatusBadge status={session.status} />
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                        <span>{formatDateLabel(session.date, locale)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                        <span>
                          {formatTime12h(session.startTime, locale)} –{' '}
                          {formatTime12h(session.endTime, locale)}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                    <span className="text-xs text-muted-foreground">
                      {chamber.bookingMode === 'info_only'
                        ? locale === 'bn'
                          ? 'ফোনে তথ্য জানুন'
                          : 'Call chamber desk'
                        : locale === 'bn'
                          ? `অনলাইন বাকি: ${formatDigits(onlineRemaining, 'bn')}`
                          : `Online left: ${onlineRemaining}`}
                    </span>

                    {isBookable ? (
                      <Link
                        href={`/book?chamber=${chamber.id}&session=${session.id}`}
                        className="inline-flex min-h-[44px] items-center rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        {locale === 'bn' ? 'স্লট বাছুন' : 'Select Slot'}
                      </Link>
                    ) : (
                      <BookingModeBadge mode={chamber.bookingMode} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

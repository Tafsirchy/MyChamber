'use client';

import Link from 'next/link';
import { ArrowRight, Clock, ExternalLink, MapPin, Phone } from 'lucide-react';
import type { ScheduleRule } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge } from '../booking-mode-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  getDhakaTodayDate,
  groupScheduleRules,
} from '../formatters';
import type { PublicChamber, PublicSession } from '../types';

export interface ChambersSectionProps {
  chambers: PublicChamber[];
  scheduleRules: ScheduleRule[];
  sessions: PublicSession[];
  todayDate?: string;
}

/**
 * Clean, single-surface multi-chamber cards with aligned horizontal baselines,
 * grouped day-chip schedules (zero repeated hours), hairline fee ledgers, and
 * booking-mode-aware footer actions.
 */
export function ChambersSection({
  chambers,
  scheduleRules,
  sessions,
  todayDate,
}: ChambersSectionProps) {
  const { locale, t } = useI18n();
  const effectiveToday = todayDate ?? getDhakaTodayDate();

  return (
    <section aria-labelledby="chambers-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="chambers-heading"
            className="text-xl font-bold text-foreground sm:text-2xl"
          >
            {t.patient.chambersTitle}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t.patient.chambersSubtitle}
          </p>
        </div>
        <Link
          href="/schedule"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span>{locale === 'bn' ? 'পূর্ণ সময়সূচি' : 'Full Schedule'}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {chambers.map((chamber) => {
          const rules = scheduleRules.filter((r) => r.chamberId === chamber.id);
          const groupedSchedules = groupScheduleRules(rules, locale);
          const chamberOpenSessions = sessions
            .filter((s) => s.chamberId === chamber.id && s.status === 'open')
            .sort((a, b) => {
              const dateCmp = a.date.localeCompare(b.date);
              return dateCmp !== 0
                ? dateCmp
                : a.startTime.localeCompare(b.startTime);
            });
          const nextSession =
            chamberOpenSessions.find((s) => s.date >= effectiveToday) ??
            chamberOpenSessions[0];
          const isInfoOnly = chamber.bookingMode === 'info_only';

          return (
            <article
              key={chamber.id}
              className="flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-xs transition-all duration-200 hover:border-primary/40 hover:shadow-sm sm:p-6"
            >
              {/* Fixed-slot header: title always sits above badge so all 3 cards align evenly */}
              <div className="space-y-2">
                <h3 className="text-lg font-bold leading-snug text-foreground">
                  {chamber.name[locale]}
                </h3>
                <div>
                  <BookingModeBadge mode={chamber.bookingMode} />
                </div>
              </div>

              {/* Address with consistent minimum height to lock divider lines across cards */}
              <p className="mt-3 flex min-h-[42px] items-start gap-1.5 text-sm leading-relaxed text-muted-foreground">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden={true}
                />
                <span>{chamber.address[locale]}</span>
              </p>

              {/* Hairline-separated grouped schedule (zero nested bordered boxes) */}
              <div className="mt-4 flex min-h-[72px] flex-col justify-center space-y-2.5 border-t border-border pt-4">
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

              {/* Clean inline fee ledger (zero nested card surface) */}
              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-4 text-xs">
                <div>
                  <dt className="text-muted-foreground">
                    {locale === 'bn' ? 'নতুন ভিজিট' : 'New'}
                  </dt>
                  <dd className="mt-1 text-sm font-bold tabular-nums text-foreground">
                    {formatBdt(chamber.fees.new, locale)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    {locale === 'bn' ? 'ফলো-আপ' : 'Follow-up'}
                  </dt>
                  <dd className="mt-1 text-sm font-bold tabular-nums text-foreground">
                    {formatBdt(chamber.fees.followUp, locale)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    {locale === 'bn' ? 'রিপোর্ট' : 'Report'}
                  </dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-1 text-sm font-bold tabular-nums text-foreground">
                    {chamber.fees.report === 0 ? (
                      <>
                        <span className="text-success">
                          {locale === 'bn' ? 'ফ্রি' : 'Free'}
                        </span>
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {locale === 'bn'
                            ? `(${formatDigits(chamber.reportFreeDays, 'bn')} দিন)`
                            : `(${chamber.reportFreeDays}d)`}
                        </span>
                      </>
                    ) : (
                      formatBdt(chamber.fees.report, locale)
                    )}
                  </dd>
                </div>
              </dl>

              {/* Mode-aware aligned footer */}
              <div className="mt-auto pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5">
                  {isInfoOnly ? (
                    <a
                      href={`tel:${chamber.contactPhone}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                      <span>{chamber.contactPhone}</span>
                    </a>
                  ) : nextSession ? (
                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                      {locale === 'bn' ? 'পরবর্তী:' : 'Next:'}{' '}
                      <strong className="text-foreground">
                        {formatDateLabel(nextSession.date, locale)}
                      </strong>
                    </span>
                  ) : (
                    <a
                      href={`tel:${chamber.contactPhone}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                      <span>{chamber.contactPhone}</span>
                    </a>
                  )}

                  <div className="flex items-center gap-2">
                    {chamber.mapUrl && (
                      <a
                        href={chamber.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${chamber.name[locale]} map`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <ExternalLink
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden={true}
                        />
                        <span>{locale === 'bn' ? 'ম্যাপ' : 'Map'}</span>
                      </a>
                    )}
                    <Link
                      href={
                        isInfoOnly
                          ? `/schedule?chamber=${chamber.id}`
                          : `/book?chamber=${chamber.id}`
                      }
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-muted px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <span>
                        {isInfoOnly
                          ? locale === 'bn'
                            ? 'বিস্তারিত'
                            : 'Details'
                          : locale === 'bn'
                            ? 'বুক করুন'
                            : 'Book Slot'}
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden={true}
                      />
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

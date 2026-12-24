'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  HeartPulse,
  HelpCircle,
} from 'lucide-react';
import type { ContentItem } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge } from './booking-mode-badge';
import { formatBdt, formatDigits } from './formatters';
import type { PublicSiteData } from './types';

/**
 * Bilingual Services & Consultation Fees directory (/services).
 */
export function ServicesView({ data }: { data: PublicSiteData }) {
  const { locale, t } = useI18n();
  const services = useMemo(
    () => data.contents.filter((c) => c.type === 'service'),
    [data.contents],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
      <section aria-labelledby="services-page-title" className="space-y-3">
        <h1
          id="services-page-title"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
        >
          {t.patient.servicesTitle}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          {locale === 'bn'
            ? 'ডা. রফিকুল হাসানের (ডেমো) সাধারণ মেডিসিন ও হৃদরোগ পরামর্শ সেবা এবং চেম্বারভিত্তিক স্বচ্ছ ফি তালিকা।'
            : 'Clinical consultation areas and transparent chamber fee structures.'}
        </p>
      </section>

      <section aria-labelledby="services-grid-heading" className="space-y-4">
        <h2
          id="services-grid-heading"
          className="text-xl font-bold text-foreground"
        >
          {t.patient.specialtiesTitle}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => (
            <Link
              key={service.id}
              href={`/services/${service.slug}`}
              className="group flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="space-y-2">
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-primary group-hover:bg-surface">
                  <HeartPulse className="h-4 w-4" aria-hidden={true} />
                </div>
                <h3 className="text-base font-bold text-foreground">
                  {service.title[locale]}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {service.body[locale]}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                <span>{locale === 'bn' ? 'বিস্তারিত দেখুন' : 'View details'}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="fees-table-heading" className="space-y-4">
        <h2
          id="fees-table-heading"
          className="text-xl font-bold text-foreground"
        >
          {t.doctor.visitFeesTitle}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {data.chambers.map((chamber) => (
            <div
              key={chamber.id}
              className="space-y-3 rounded-2xl border border-border bg-surface p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-base font-bold text-foreground">
                  {chamber.name[locale]}
                </h3>
                <BookingModeBadge mode={chamber.bookingMode} />
              </div>
              <p className="text-xs text-muted-foreground">
                {chamber.area[locale]}
              </p>
              <dl className="space-y-2 border-t border-border pt-3 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t.patient.newVisitFee}</dt>
                  <dd className="font-bold tabular-nums text-foreground">
                    {formatBdt(chamber.fees.new, locale)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">
                    {t.patient.followUpFee} (
                    {locale === 'bn'
                      ? `${formatDigits(chamber.followUpDays, 'bn')} দিন`
                      : `${chamber.followUpDays}d`}
                    )
                  </dt>
                  <dd className="font-bold tabular-nums text-foreground">
                    {formatBdt(chamber.fees.followUp, locale)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">
                    {t.patient.reportReviewFee} (
                    {locale === 'bn'
                      ? `${formatDigits(chamber.reportFreeDays, 'bn')} দিন`
                      : `${chamber.reportFreeDays}d`}
                    )
                  </dt>
                  <dd className="font-bold tabular-nums text-foreground">
                    {formatBdt(chamber.fees.report, locale)}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/book"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
        </Link>
        <Link
          href="/schedule"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span>{locale === 'bn' ? 'সময়সূচি দেখুন' : 'View Schedule'}</span>
        </Link>
      </div>
    </div>
  );
}

/**
 * Bilingual single-service detail page (/services/[slug]).
 */
export function ServiceDetailView({
  data,
  service,
}: {
  data: PublicSiteData;
  service: ContentItem;
}) {
  const { locale, t } = useI18n();
  const relatedFaqs = useMemo(
    () => data.contents.filter((c) => c.type === 'faq').slice(0, 3),
    [data.contents],
  );

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <div>
        <Link
          href="/services"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>{locale === 'bn' ? 'সব সেবায় ফিরুন' : 'Back to Services'}</span>
        </Link>
      </div>

      <article className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-muted text-primary">
          <HeartPulse className="h-5 w-5" aria-hidden={true} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {service.title[locale]}
        </h1>
        <p className="text-base leading-relaxed text-muted-foreground">
          {service.body[locale]}
        </p>

        <div className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">
          <p className="font-semibold">
            {locale === 'bn'
              ? 'পরামর্শের আগে করণীয়'
              : 'Preparing for your consultation'}
          </p>
          <p className="mt-1 text-muted-foreground">
            {locale === 'bn'
              ? 'পূর্বের প্রেসক্রিপশন, সাম্প্রতিক ইসিজি বা রক্তের রিপোর্ট এবং চলমান ওষুধের তালিকা সাথে নিয়ে আসুন।'
              : 'Bring prior prescriptions, recent ECG or blood work reports, and a list of current medications.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Link
            href="/book"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
          </Link>
          <Link
            href="/schedule"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span>{locale === 'bn' ? 'চেম্বার সময়সূচি' : 'Chamber Schedule'}</span>
          </Link>
        </div>
      </article>

      <section aria-labelledby="service-fees-heading" className="space-y-4">
        <h2
          id="service-fees-heading"
          className="text-lg font-bold text-foreground"
        >
          {t.doctor.visitFeesTitle}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {data.chambers.map((chamber) => (
            <div
              key={chamber.id}
              className="rounded-xl border border-border bg-surface p-4 text-sm"
            >
              <p className="font-bold text-foreground">{chamber.name[locale]}</p>
              <p className="text-xs text-muted-foreground">
                {chamber.area[locale]}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {t.patient.newVisitFee}:{' '}
                <strong className="text-foreground">
                  {formatBdt(chamber.fees.new, locale)}
                </strong>
              </p>
              <p className="text-xs text-muted-foreground">
                {t.patient.followUpFee}:{' '}
                <strong className="text-foreground">
                  {formatBdt(chamber.fees.followUp, locale)}
                </strong>
              </p>
            </div>
          ))}
        </div>
      </section>

      {relatedFaqs.length > 0 && (
        <section aria-labelledby="related-faq-heading" className="space-y-3">
          <h2
            id="related-faq-heading"
            className="flex items-center gap-2 text-lg font-bold text-foreground"
          >
            <HelpCircle className="h-5 w-5 text-primary" aria-hidden={true} />
            <span>{t.patient.faqTitle}</span>
          </h2>
          <div className="space-y-3">
            {relatedFaqs.map((faq) => (
              <div
                key={faq.id}
                className="rounded-xl border border-border bg-surface p-4"
              >
                <h3 className="text-sm font-bold text-foreground">
                  {faq.title[locale]}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {faq.body[locale]}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

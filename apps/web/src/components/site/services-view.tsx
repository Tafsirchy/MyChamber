'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  Droplets,
  FileSearch,
  HeartPulse,
  HelpCircle,
  Phone,
  Search,
  ShieldCheck,
  Stethoscope,
  Thermometer,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { ContentItem, Locale } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge } from './booking-mode-badge';
import { formatBdt, formatDigits } from './formatters';
import type { PublicSiteData } from './types';

type ServiceCategory = 'all' | 'heart_bp' | 'reports_labs' | 'general';

function resolveServiceMeta(slug: string): {
  icon: LucideIcon;
  category: Exclude<ServiceCategory, 'all'>;
} {
  const s = slug.toLowerCase();
  if (s.includes('hypertension') || s.includes('bp') || s.includes('pressure')) {
    return { icon: Activity, category: 'heart_bp' };
  }
  if (s.includes('chest') || s.includes('cardiac') || s.includes('heart')) {
    return { icon: HeartPulse, category: 'heart_bp' };
  }
  if (s.includes('diabetes') || s.includes('metabolic')) {
    return { icon: Droplets, category: 'reports_labs' };
  }
  if (
    s.includes('ecg') ||
    s.includes('echo') ||
    s.includes('report') ||
    s.includes('lab')
  ) {
    return { icon: FileSearch, category: 'reports_labs' };
  }
  if (s.includes('fever') || s.includes('medicine')) {
    return { icon: Thermometer, category: 'general' };
  }
  if (s.includes('prevent') || s.includes('senior') || s.includes('checkup')) {
    return { icon: ShieldCheck, category: 'general' };
  }
  return { icon: Stethoscope, category: 'general' };
}

function getCategoryLabel(
  category: Exclude<ServiceCategory, 'all'>,
  locale: Locale,
): string {
  const labels: Record<
    Exclude<ServiceCategory, 'all'>,
    Record<Locale, string>
  > = {
    heart_bp: { en: 'Heart & BP', bn: 'হার্ট ও প্রেশার' },
    reports_labs: { en: 'Reports & Labs', bn: 'রিপোর্ট ও ল্যাব' },
    general: { en: 'General Medicine', bn: 'সাধারণ মেডিসিন' },
  };
  return labels[category][locale];
}

/**
 * International-standard Services & Fee Comparator directory (/services):
 * Live search + symptom category filter, single-surface hairline clinical index
 * with distinct icons, side-by-side desktop fee matrix (cards on mobile),
 * smart-fee reassurance strip, and strictly 1 Warm Coral CTA.
 */
export function ServicesView({ data }: { data: PublicSiteData }) {
  const { locale, t } = useI18n();
  const [activeCategory, setActiveCategory] = useState<ServiceCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const enrichedServices = useMemo(
    () =>
      data.contents
        .filter((c) => c.type === 'service')
        .map((service) => ({
          service,
          ...resolveServiceMeta(service.slug),
        })),
    [data.contents],
  );

  const tabs: Array<{
    id: ServiceCategory;
    label: string;
    count: number;
  }> = useMemo(
    () => [
      {
        id: 'all',
        label: locale === 'bn' ? 'সব সেবা' : 'All Areas',
        count: enrichedServices.length,
      },
      {
        id: 'heart_bp',
        label: getCategoryLabel('heart_bp', locale),
        count: enrichedServices.filter((x) => x.category === 'heart_bp').length,
      },
      {
        id: 'reports_labs',
        label: getCategoryLabel('reports_labs', locale),
        count: enrichedServices.filter((x) => x.category === 'reports_labs')
          .length,
      },
      {
        id: 'general',
        label: getCategoryLabel('general', locale),
        count: enrichedServices.filter((x) => x.category === 'general').length,
      },
    ],
    [enrichedServices, locale],
  );

  const visibleServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedServices.filter(({ service, category }) => {
      if (activeCategory !== 'all' && category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        service.title.en.toLowerCase().includes(q) ||
        service.title.bn.toLowerCase().includes(q) ||
        service.body.en.toLowerCase().includes(q) ||
        service.body.bn.toLowerCase().includes(q)
      );
    });
  }, [enrichedServices, activeCategory, searchQuery]);

  const isSingleResult = visibleServices.length === 1;

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-6 sm:py-10">
      {/* Band 1 — Editorial Header + Above-the-Fold CTA + Search & Focus Filters */}
      <section aria-labelledby="services-page-title" className="space-y-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <h1
              id="services-page-title"
              className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-[34px]"
            >
              {t.patient.servicesTitle}
            </h1>
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? `${data.doctor.name.bn}-এর সাধারণ মেডিসিন ও হৃদরোগ পরামর্শ সেবা এবং চেম্বারভিত্তিক স্বচ্ছ ফি তালিকা।`
                : 'Evidence-based consultation areas with transparent chamber-by-chamber fee comparison.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/book"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
            </Link>
            <a
              href="#fee-comparison"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>{locale === 'bn' ? 'ফি তুলনা' : 'Compare Fees'}</span>
              <ArrowDown className="h-4 w-4 text-primary" aria-hidden={true} />
            </a>
          </div>
        </div>

        {/* Search + Symptom Filter Bar */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label={
              locale === 'bn'
                ? 'ক্লিনিক্যাল ফোকাস ফিল্টার'
                : 'Filter clinical focus areas'
            }
            className="flex flex-wrap items-center gap-2"
          >
            {tabs.map((tab) => {
              if (tab.id !== 'all' && tab.count === 0) return null;
              const isSelected = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveCategory(tab.id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm ${
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-surface text-foreground hover:border-primary/40 hover:bg-muted'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none tabular-nums ${
                      isSelected
                        ? 'bg-white/20 text-primary-foreground'
                        : 'bg-muted text-primary'
                    }`}
                  >
                    {formatDigits(tab.count, locale)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:max-w-xs">
            <label htmlFor="services-search-input" className="sr-only">
              {locale === 'bn'
                ? 'সেবা বা লক্ষণ খুঁজুন'
                : 'Search service, test, or symptom'}
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden={true}
            />
            <input
              id="services-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                locale === 'bn'
                  ? 'যেমন: ECG, প্রেশার, জ্বর…'
                  : 'Search ECG, BP, diabetes…'
              }
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface py-2 pl-10 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={locale === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
                className="absolute top-1/2 right-1 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Band 2 — Single-Surface Hairline Clinical Index (distinct icons, zero repetitive card grid) */}
      <section aria-labelledby="services-grid-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="services-grid-heading"
            className="text-xl font-bold text-foreground sm:text-2xl"
          >
            {t.patient.specialtiesTitle}
          </h2>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {locale === 'bn'
              ? `${formatDigits(visibleServices.length, 'bn')}টি সেবা প্রদর্শিত হচ্ছে`
              : `Showing ${visibleServices.length} of ${enrichedServices.length}`}
          </span>
        </div>

        {visibleServices.length > 0 ? (
          <div
            data-testid="services-directory-index"
            className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs"
          >
            <div
              key={`${activeCategory}-${searchQuery}`}
              className={`mc-stage-enter grid divide-y divide-border ${
                isSingleResult ? 'grid-cols-1' : 'md:grid-cols-2 md:divide-y-0'
              }`}
            >
              {visibleServices.map(({ service, icon: Icon, category }, index) => {
                const isRightCol = !isSingleResult && index % 2 === 1;
                const totalRows = Math.ceil(visibleServices.length / 2);
                const currentRow = Math.floor(index / 2);
                const isLastRowDesktop =
                  isSingleResult || currentRow === totalRows - 1;

                return (
                  <Link
                    key={service.id}
                    href={`/services/${service.slug}`}
                    className={`group flex h-full items-start gap-4 p-5 transition-colors hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:p-6 ${
                      isRightCol ? 'md:border-l md:border-border' : ''
                    } ${!isLastRowDesktop ? 'md:border-b md:border-border' : ''}`}
                  >
                    <span className="mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted text-primary transition-colors group-hover:bg-surface">
                      <Icon className="h-5 w-5" aria-hidden={true} />
                    </span>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                          {getCategoryLabel(category, locale)}
                        </span>
                      </div>

                      <h3 className="text-base font-bold leading-snug text-foreground group-hover:text-primary">
                        {service.title[locale]}
                      </h3>

                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {service.body[locale]}
                      </p>

                      <span className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-primary">
                        <span>
                          {locale === 'bn' ? 'বিস্তারিত ও প্রস্তুতি' : 'View details & prep'}
                        </span>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-1"
                          aria-hidden={true}
                        />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface p-10 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-primary">
              <Search className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="space-y-1">
              <p className="text-base font-bold text-foreground">
                {locale === 'bn'
                  ? 'এই নামে কোনো সেবা পাওয়া যায়নি'
                  : 'No matching services found'}
              </p>
              <p className="max-w-md text-sm text-muted-foreground">
                {locale === 'bn'
                  ? 'অন্য কোনো শব্দ দিয়ে চেষ্টা করুন অথবা সরাসরি চেম্বারে ফোন করে জেনে নিন।'
                  : 'Try another keyword or call the chamber desk to confirm whether this consultation is available.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {locale === 'bn' ? 'ফিল্টার রিসেট করুন' : 'Clear filters'}
              </button>
              <a
                href={`tel:${data.doctor.phone}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
              >
                <Phone className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{data.doctor.phone}</span>
              </a>
            </div>
          </div>
        )}
      </section>

      {/* Band 3 — Side-by-Side Fee Comparison Matrix (Desktop Table / Mobile Cards) */}
      <section
        id="fee-comparison"
        aria-labelledby="fees-table-heading"
        className="scroll-mt-24 space-y-4"
      >
        <div className="space-y-1">
          <h2
            id="fees-table-heading"
            className="text-xl font-bold text-foreground sm:text-2xl"
          >
            {t.doctor.visitFeesTitle}
          </h2>
          <p className="text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'প্রতিটি চেম্বারের নতুন ভিজিট, ফলো-আপ সময়সীমা ও ফ্রি রিপোর্ট দেখানোর নীতি এক নজরে তুলনা করুন।'
              : 'Compare new consultation, follow-up windows, and free report-review policies across every chamber.'}
          </p>
        </div>

        {/* Desktop Comparison Table */}
        <div
          data-testid="fees-comparison-matrix"
          className="hidden overflow-x-auto rounded-2xl border border-border bg-surface shadow-xs md:block"
        >
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-background/70">
                <th
                  scope="col"
                  className="w-[24%] px-6 py-4 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
                >
                  {locale === 'bn' ? 'ফি ও নীতিমালা' : 'Visit Type & Policy'}
                </th>
                {data.chambers.map((chamber) => (
                  <th
                    key={chamber.id}
                    scope="col"
                    className="border-l border-border px-5 py-4 align-top"
                  >
                    <div className="space-y-1.5">
                      <p className="text-base font-bold text-foreground">
                        {chamber.name[locale]}
                      </p>
                      <p className="text-xs font-normal text-muted-foreground">
                        {chamber.area[locale]}
                      </p>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <th
                  scope="row"
                  className="px-6 py-3.5 text-sm font-medium text-muted-foreground"
                >
                  {locale === 'bn' ? 'বুকিং পদ্ধতি' : 'Booking Mode'}
                </th>
                {data.chambers.map((chamber) => (
                  <td
                    key={chamber.id}
                    className="border-l border-border px-5 py-3.5"
                  >
                    <BookingModeBadge mode={chamber.bookingMode} />
                  </td>
                ))}
              </tr>

              <tr>
                <th
                  scope="row"
                  className="px-6 py-3.5 text-sm font-medium text-muted-foreground"
                >
                  {t.patient.newVisitFee}
                </th>
                {data.chambers.map((chamber) => (
                  <td
                    key={chamber.id}
                    className="border-l border-border px-5 py-3.5 text-base font-bold text-foreground tabular-nums"
                  >
                    {formatBdt(chamber.fees.new, locale)}
                  </td>
                ))}
              </tr>

              <tr>
                <th
                  scope="row"
                  className="px-6 py-3.5 text-sm font-medium text-muted-foreground"
                >
                  {t.patient.followUpFee}
                </th>
                {data.chambers.map((chamber) => (
                  <td
                    key={chamber.id}
                    className="border-l border-border px-5 py-3.5 tabular-nums"
                  >
                    <span className="text-base font-bold text-foreground">
                      {formatBdt(chamber.fees.followUp, locale)}
                    </span>
                    <span className="ml-2 text-xs font-medium text-muted-foreground">
                      {locale === 'bn'
                        ? `(${formatDigits(chamber.followUpDays, 'bn')} দিনের মধ্যে)`
                        : `(within ${chamber.followUpDays}d)`}
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <th
                  scope="row"
                  className="px-6 py-3.5 text-sm font-medium text-muted-foreground"
                >
                  {t.patient.reportReviewFee}
                </th>
                {data.chambers.map((chamber) => (
                  <td
                    key={chamber.id}
                    className="border-l border-border px-5 py-3.5 tabular-nums"
                  >
                    {chamber.fees.report === 0 ? (
                      <>
                        <span className="text-base font-bold text-success">
                          {locale === 'bn' ? 'ফ্রি (৳০)' : 'Free (৳0)'}
                        </span>
                        <span className="ml-2 text-xs font-medium text-muted-foreground">
                          {locale === 'bn'
                            ? `(${formatDigits(chamber.reportFreeDays, 'bn')} দিনের মধ্যে)`
                            : `(within ${chamber.reportFreeDays}d)`}
                        </span>
                      </>
                    ) : (
                      <span className="text-base font-bold text-foreground">
                        {formatBdt(chamber.fees.report, locale)}
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              <tr className="bg-background/40">
                <th
                  scope="row"
                  className="px-6 py-4 text-sm font-medium text-muted-foreground"
                >
                  {locale === 'bn' ? 'পরবর্তী ধাপ' : 'Book or Call'}
                </th>
                {data.chambers.map((chamber) => {
                  const isInfoOnly = chamber.bookingMode === 'info_only';
                  return (
                    <td
                      key={chamber.id}
                      className="border-l border-border px-5 py-4"
                    >
                      {isInfoOnly ? (
                        <a
                          href={`tel:${chamber.contactPhone}`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                          <span>{chamber.contactPhone}</span>
                        </a>
                      ) : (
                        <Link
                          href={`/book?chamber=${chamber.id}`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-muted px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <span>
                            {locale === 'bn' ? 'স্লট বুক করুন' : 'Book Slot'}
                          </span>
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden={true}
                          />
                        </Link>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Fee Cards (fixed header layout, zero overflow at 360px) */}
        <div className="grid gap-4 md:hidden">
          {data.chambers.map((chamber) => {
            const isInfoOnly = chamber.bookingMode === 'info_only';
            return (
              <article
                key={chamber.id}
                className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs"
              >
                <div className="space-y-2">
                  <h3 className="text-base font-bold text-foreground">
                    {chamber.name[locale]}
                  </h3>
                  <div>
                    <BookingModeBadge mode={chamber.bookingMode} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {chamber.area[locale]}
                  </p>
                </div>

                <dl className="divide-y divide-border border-y border-border text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-muted-foreground">
                      {t.patient.newVisitFee}
                    </dt>
                    <dd className="font-bold tabular-nums text-foreground">
                      {formatBdt(chamber.fees.new, locale)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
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
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-muted-foreground">
                      {t.patient.reportReviewFee} (
                      {locale === 'bn'
                        ? `${formatDigits(chamber.reportFreeDays, 'bn')} দিন`
                        : `${chamber.reportFreeDays}d`}
                      )
                    </dt>
                    <dd
                      className={`font-bold tabular-nums ${
                        chamber.fees.report === 0
                          ? 'text-success'
                          : 'text-foreground'
                      }`}
                    >
                      {formatBdt(chamber.fees.report, locale)}
                    </dd>
                  </div>
                </dl>

                {isInfoOnly ? (
                  <a
                    href={`tel:${chamber.contactPhone}`}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
                  >
                    <Phone className="h-4 w-4 shrink-0" aria-hidden={true} />
                    <span>{chamber.contactPhone}</span>
                  </a>
                ) : (
                  <Link
                    href={`/book?chamber=${chamber.id}`}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-muted px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span>
                      {locale === 'bn' ? 'স্লট বুক করুন' : 'Book Slot'}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0"
                      aria-hidden={true}
                    />
                  </Link>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Band 4 — Smart-Fee Reassurance Strip (Zero Coral) */}
      <section
        aria-label={
          locale === 'bn' ? 'ফি সহায়তা ও সময়সূচি' : 'Fee guidance and schedule'
        }
        className="flex flex-col gap-4 rounded-2xl border border-border bg-muted p-6 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary shadow-xs">
            <CheckCircle2 className="h-5 w-5" aria-hidden={true} />
          </span>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground">
              {locale === 'bn'
                ? 'কোন ভিজিট ফি প্রযোজ্য নিশ্চিত নন?'
                : 'Not sure which visit fee applies?'}
            </h2>
            <p className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
              {locale === 'bn'
                ? 'বুকিংয়ের সময় আপনার আগের ভিজিটের তারিখ অনুযায়ী ফলো-আপ বা ফ্রি রিপোর্ট রিভিউ ফি স্বয়ংক্রিয়ভাবে হিসাব করে দেখানো হয়।'
                : 'During booking, follow-up and free report-review eligibility are calculated automatically from your previous visit record.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`tel:${data.doctor.phone}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
          >
            <Phone className="h-4 w-4 text-primary" aria-hidden={true} />
            <span>{data.doctor.phone}</span>
          </a>
          <Link
            href="/schedule"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Calendar className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'সময়সূচি দেখুন' : 'View Schedule'}</span>
          </Link>
        </div>
      </section>
    </div>
  );
}

/**
 * Bilingual single-service detail page (/services/[slug]):
 * Distinct clinical icon, preparation checklist, sticky fee & booking aside,
 * interactive FAQ accordion, and related services strip.
 */
export function ServiceDetailView({
  data,
  service,
}: {
  data: PublicSiteData;
  service: ContentItem;
}) {
  const { locale, t } = useI18n();
  const { icon: ServiceIcon, category } = useMemo(
    () => resolveServiceMeta(service.slug),
    [service.slug],
  );
  const relatedFaqs = useMemo(
    () => data.contents.filter((c) => c.type === 'faq').slice(0, 4),
    [data.contents],
  );
  const relatedServices = useMemo(
    () =>
      data.contents
        .filter((c) => c.type === 'service' && c.id !== service.id)
        .slice(0, 3),
    [data.contents, service.id],
  );
  const [openFaqId, setOpenFaqId] = useState<string | null>(
    () => relatedFaqs[0]?.id ?? null,
  );

  const prepPoints = [
    locale === 'bn'
      ? 'পূর্বের প্রেসক্রিপশন ও পুরোনো চিকিৎসার কাগজপত্র'
      : 'Previous prescriptions and past discharge notes',
    locale === 'bn'
      ? 'সাম্প্রতিক ইসিজি, ইকো, লিপিড বা রক্তের রিপোর্ট'
      : 'Recent ECG, Echo, lipid profile, or routine blood reports',
    locale === 'bn'
      ? 'চলমান সব ওষুধের তালিকা বা প্যাকেটের পরিষ্কার ছবি'
      : 'Current daily medicine list or clear packet photos',
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
      <div>
        <Link
          href="/services"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>{locale === 'bn' ? 'সব সেবায় ফিরুন' : 'Back to Services'}</span>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.9fr] lg:items-start">
        {/* Main Clinical Detail */}
        <article className="space-y-6 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-primary">
              <ServiceIcon className="h-6 w-6" aria-hidden={true} />
            </span>
            <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-semibold text-primary">
              {getCategoryLabel(category, locale)}
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {service.title[locale]}
            </h1>
            <p className="max-w-[65ch] text-base leading-relaxed text-muted-foreground">
              {service.body[locale]}
            </p>
          </div>

          <div className="space-y-3 border-t border-border pt-5">
            <h2 className="text-base font-bold text-foreground">
              {locale === 'bn'
                ? 'পরামর্শের আগে সাথে রাখুন'
                : 'What to Bring to Your Consultation'}
            </h2>
            <ul className="space-y-2.5 text-sm text-foreground">
              {prepPoints.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-success"
                    aria-hidden={true}
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-5">
            <Link
              href="/book"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
            </Link>
            <Link
              href="/schedule"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Calendar className="h-4 w-4 text-primary" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'চেম্বার সময়সূচি' : 'Chamber Schedule'}
              </span>
            </Link>
          </div>
        </article>

        {/* Right — Single-Surface Chamber Fee Summary */}
        <aside
          aria-labelledby="service-fees-heading"
          className="space-y-4 rounded-2xl border border-border bg-muted p-6"
        >
          <div className="space-y-1">
            <h2
              id="service-fees-heading"
              className="text-lg font-bold text-foreground"
            >
              {t.doctor.visitFeesTitle}
            </h2>
            <p className="text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'চেম্বার অনুযায়ী বর্তমান ফি তালিকা।'
                : 'Upfront fees across all available chambers.'}
            </p>
          </div>

          <div className="divide-y divide-border border-t border-border">
            {data.chambers.map((chamber) => (
              <div key={chamber.id} className="space-y-2 py-4 first:pt-4 last:pb-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-foreground">
                    {chamber.name[locale]}
                  </p>
                  <BookingModeBadge mode={chamber.bookingMode} />
                </div>
                <dl className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div>
                    <dt className="text-muted-foreground">
                      {locale === 'bn' ? 'নতুন' : 'New'}
                    </dt>
                    <dd className="mt-0.5 font-bold text-foreground">
                      {formatBdt(chamber.fees.new, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {locale === 'bn' ? 'ফলো-আপ' : 'Follow-up'}
                    </dt>
                    <dd className="mt-0.5 font-bold text-foreground">
                      {formatBdt(chamber.fees.followUp, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {locale === 'bn' ? 'রিপোর্ট' : 'Report'}
                    </dt>
                    <dd
                      className={`mt-0.5 font-bold ${
                        chamber.fees.report === 0
                          ? 'text-success'
                          : 'text-foreground'
                      }`}
                    >
                      {chamber.fees.report === 0
                        ? locale === 'bn'
                          ? `ফ্রি (${formatDigits(chamber.reportFreeDays, 'bn')} দিন)`
                          : `Free (${chamber.reportFreeDays}d)`
                        : formatBdt(chamber.fees.report, locale)}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* Interactive Related FAQ Accordion */}
      {relatedFaqs.length > 0 && (
        <section aria-labelledby="related-faq-heading" className="space-y-4">
          <h2
            id="related-faq-heading"
            className="flex items-center gap-2 text-xl font-bold text-foreground"
          >
            <HelpCircle className="h-5 w-5 text-primary" aria-hidden={true} />
            <span>{t.patient.faqTitle}</span>
          </h2>
          <div className="divide-y divide-border rounded-2xl border border-border bg-surface">
            {relatedFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="px-5 py-1.5">
                  <button
                    id={`service-faq-trigger-${faq.id}`}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`service-faq-panel-${faq.id}`}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-4 py-2 text-left text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-base"
                  >
                    <span>{faq.title[locale]}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-primary transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden={true}
                    />
                  </button>
                  <div
                    id={`service-faq-panel-${faq.id}`}
                    role="region"
                    aria-labelledby={`service-faq-trigger-${faq.id}`}
                    data-open={isOpen ? 'true' : 'false'}
                    aria-hidden={!isOpen}
                    className="mc-accordion-grid"
                  >
                    <div
                      className={`mc-accordion-inner ${isOpen ? '' : 'invisible'}`}
                    >
                      <p className="pb-4 pt-1 text-sm leading-relaxed text-muted-foreground">
                        {faq.body[locale]}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Related Services */}
      {relatedServices.length > 0 && (
        <section aria-labelledby="related-services-heading" className="space-y-4">
          <h2
            id="related-services-heading"
            className="text-xl font-bold text-foreground"
          >
            {locale === 'bn'
              ? 'অন্যান্য পরামর্শ সেবা'
              : 'Other Consultation Areas'}
          </h2>
          <div className="grid divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-xs md:grid-cols-3 md:divide-x md:divide-y-0">
            {relatedServices.map((item) => {
              const { icon: Icon } = resolveServiceMeta(item.slug);
              return (
                <Link
                  key={item.id}
                  href={`/services/${item.slug}`}
                  className="group flex items-start gap-3 p-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                >
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
                    <Icon className="h-4 w-4" aria-hidden={true} />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-foreground group-hover:text-primary">
                    {item.title[locale]}
                  </span>
                  <ArrowRight
                    className="mt-1 h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1"
                    aria-hidden={true}
                  />
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

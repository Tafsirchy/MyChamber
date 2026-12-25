'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Droplets,
  FileSearch,
  HeartPulse,
  ShieldCheck,
  Stethoscope,
  Thermometer,
  type LucideIcon,
} from 'lucide-react';
import type { ContentItem } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { formatDigits } from '../formatters';

export interface ServicesSectionProps {
  services: ContentItem[];
}

type ServiceCategory = 'all' | 'heart_bp' | 'reports_labs' | 'general';

function resolveServiceMeta(slug: string): {
  icon: LucideIcon;
  category: Exclude<ServiceCategory, 'all'>;
} {
  const s = slug.toLowerCase();
  if (s.includes('hypertension') || s.includes('bp') || s.includes('pressure')) {
    return { icon: Activity, category: 'heart_bp' };
  }
  if (
    s.includes('chest') ||
    s.includes('cardiac') ||
    s.includes('heart')
  ) {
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

/**
 * Anthropic / Cal.com-inspired calm Editorial Index for Clinical Focus Areas:
 * replaces repetitive identical-icon card grids with a single hairline-divided
 * surface, distinct clinical icons, and symptom-based category filters.
 */
export function ServicesSection({ services }: ServicesSectionProps) {
  const { locale, t } = useI18n();
  const [activeCategory, setActiveCategory] = useState<ServiceCategory>('all');

  const enriched = useMemo(
    () =>
      services.map((service) => ({
        service,
        ...resolveServiceMeta(service.slug),
      })),
    [services],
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
        count: enriched.length,
      },
      {
        id: 'heart_bp',
        label: locale === 'bn' ? 'হার্ট ও প্রেশার' : 'Heart & BP',
        count: enriched.filter((x) => x.category === 'heart_bp').length,
      },
      {
        id: 'reports_labs',
        label: locale === 'bn' ? 'রিপোর্ট ও ল্যাব' : 'Reports & Labs',
        count: enriched.filter((x) => x.category === 'reports_labs').length,
      },
      {
        id: 'general',
        label: locale === 'bn' ? 'সাধারণ মেডিসিন' : 'General Medicine',
        count: enriched.filter((x) => x.category === 'general').length,
      },
    ],
    [enriched, locale],
  );

  const visibleServices = useMemo(
    () =>
      activeCategory === 'all'
        ? enriched
        : enriched.filter((item) => item.category === activeCategory),
    [activeCategory, enriched],
  );

  if (services.length === 0) {
    return null;
  }

  const isSingleResult = visibleServices.length === 1;

  return (
    <section aria-labelledby="services-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="services-heading"
            className="text-xl font-bold text-foreground sm:text-2xl"
          >
            {t.patient.specialtiesTitle}
          </h2>
          <p className="text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'লক্ষণ বা প্রয়োজন অনুযায়ী পরামর্শের ক্ষেত্র বেছে নিন।'
              : 'Filter by symptom or consultation focus to see what to bring.'}
          </p>
        </div>
        <Link
          href="/services"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span>{t.common.viewAll}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
        </Link>
      </div>

      {/* Symptom / Focus Filter Tabs */}
      {enriched.length > 2 && (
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
      )}

      {/* Single Hairline-Divided Editorial Index Surface (no nested box grid) */}
      <div
        data-testid="services-editorial-index"
        className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs"
      >
        <div
          key={activeCategory}
          className={`mc-stage-enter grid divide-y divide-border ${
            isSingleResult ? 'grid-cols-1' : 'md:grid-cols-2 md:divide-y-0'
          }`}
        >
          {visibleServices.map(({ service, icon: Icon }, index) => {
            const isRightCol = !isSingleResult && index % 2 === 1;
            const totalRows = Math.ceil(visibleServices.length / 2);
            const currentRow = Math.floor(index / 2);
            const isLastRowDesktop =
              isSingleResult || currentRow === totalRows - 1;

            return (
              <Link
                key={service.id}
                href={`/services/${service.slug}`}
                className={`group flex min-h-[96px] items-start gap-4 p-5 transition-colors hover:bg-muted/55 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:p-6 ${
                  isRightCol ? 'md:border-l md:border-border' : ''
                } ${!isLastRowDesktop ? 'md:border-b md:border-border' : ''}`}
              >
                <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary transition-colors group-hover:bg-surface">
                  <Icon className="h-5 w-5" aria-hidden={true} />
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-sm font-bold leading-snug text-foreground group-hover:text-primary sm:text-base">
                    {service.title[locale]}
                  </h3>
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    {service.body[locale]}
                  </p>
                </div>

                <ArrowRight
                  className="mt-1 h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1"
                  aria-hidden={true}
                />
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

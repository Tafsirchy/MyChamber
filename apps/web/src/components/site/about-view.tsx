'use client';

import Link from 'next/link';
import {
  Award,
  BookOpen,
  CalendarPlus,
  Globe,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge } from './booking-mode-badge';
import { formatDigits, formatRuleSchedule } from './formatters';
import type { PublicSiteData } from './types';

/**
 * Bilingual About Doctor view with verified credentials, clinical philosophy, and practice locations.
 */
export function AboutView({ data }: { data: PublicSiteData }) {
  const { locale, t } = useI18n();
  const { doctor, chambers, scheduleRules } = data;

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
      <section
        aria-labelledby="about-doctor-title"
        className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8"
      >
        <div className="space-y-2">
          <h1
            id="about-doctor-title"
            className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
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
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'ডেমো প্রোফাইল' : 'DEMO PROFILE'}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 font-mono text-xs font-medium text-foreground">
            {locale === 'bn'
              ? `বিএমডিসি রেজি: ${doctor.bmdcNo}`
              : `BMDC Reg: ${doctor.bmdcNo}`}
          </span>
        </div>

        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          {doctor.bio[locale]}
        </p>

        <div className="grid gap-3 pt-2 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-background p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Award className="h-4 w-4 text-primary" aria-hidden={true} />
              <span>{t.patient.experienceLabel}</span>
            </div>
            <p className="mt-1.5 text-base font-bold text-foreground">
              {doctor.experienceYears !== undefined
                ? locale === 'bn'
                  ? `${formatDigits(doctor.experienceYears, 'bn')} বছর`
                  : `${doctor.experienceYears} years`
                : '—'}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Globe className="h-4 w-4 text-primary" aria-hidden={true} />
              <span>{t.patient.languagesSpokenLabel}</span>
            </div>
            <p className="mt-1.5 text-base font-bold text-foreground">
              {locale === 'bn' ? 'বাংলা ও ইংরেজি' : 'English & Bangla'}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Stethoscope className="h-4 w-4 text-primary" aria-hidden={true} />
              <span>{t.doctor.activeChambersCount}</span>
            </div>
            <p className="mt-1.5 text-base font-bold text-foreground">
              {formatDigits(chambers.length, locale)}
            </p>
          </div>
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
            href="/services"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
            <span>{locale === 'bn' ? 'সেবাসমূহ দেখুন' : 'View Services'}</span>
          </Link>
        </div>
      </section>

      <section
        aria-labelledby="ethical-commitments-heading"
        className="space-y-4 rounded-2xl border border-border bg-muted p-6"
      >
        <h2
          id="ethical-commitments-heading"
          className="text-lg font-bold text-foreground"
        >
          {locale === 'bn'
            ? 'নৈতিক চিকিৎসা ও স্বচ্ছতার অঙ্গীকার'
            : 'Clinical Ethics & Transparency Standards'}
        </h2>
        <ul className="grid gap-3 text-sm text-foreground sm:grid-cols-2">
          <li className="rounded-xl border border-border bg-surface p-4">
            {locale === 'bn'
              ? 'কোনো অতিরঞ্জিত রোগী সংখ্যা বা নিরাময়ের গ্যারান্টি দাবি করা হয় না; প্রতিটি পরামর্শ প্রমাণভিত্তিক নির্দেশিকা অনুসরণ করে।'
              : 'No exaggerated patient claims or guaranteed-cure promises; every consultation follows evidence-based clinical guidelines.'}
          </li>
          <li className="rounded-xl border border-border bg-surface p-4">
            {locale === 'bn'
              ? 'নতুন রোগী, ফলো-আপ ও রিপোর্ট দেখানোর ফি বুকিংয়ের আগেই স্পষ্টভাবে দেখানো হয়।'
              : 'New consultation, follow-up, and free report review fees are displayed transparently before booking.'}
          </li>
        </ul>
      </section>

      <section aria-labelledby="about-chambers-heading" className="space-y-4">
        <h2
          id="about-chambers-heading"
          className="text-xl font-bold text-foreground"
        >
          {t.patient.chambersTitle}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {chambers.map((chamber) => {
            const rules = scheduleRules.filter((r) => r.chamberId === chamber.id);
            return (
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
                <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
                  <span>{chamber.address[locale]}</span>
                </p>
                <div className="space-y-1 text-xs text-foreground">
                  {rules.map((rule) => (
                    <p key={rule.id}>{formatRuleSchedule(rule, locale)}</p>
                  ))}
                </div>
                <a
                  href={`tel:${chamber.contactPhone}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{chamber.contactPhone}</span>
                </a>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

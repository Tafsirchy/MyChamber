'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarPlus,
  Download,
  FileCheck2,
  Globe,
  GraduationCap,
  Info,
  Lock,
  QrCode,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import { formatDigits, getDhakaTodayDate } from './formatters';
import { ChambersSection } from './home/chambers-section';
import type { PublicSiteData } from './types';

type DossierTab = 'qualifications' | 'standards' | 'focus';

function parseDegreeEntries(rawDegrees: string): {
  entries: string[];
  note: string | null;
} {
  const [mainPart, ...noteParts] = rawDegrees.split(/\s+[—–-]\s+/);
  const entries = (mainPart ?? rawDegrees)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const note = noteParts.join(' — ').trim() || null;
  return { entries, note };
}

/**
 * International-standard physician profile (/about):
 * 4-band calm editorial architecture matching Home (max-w-6xl, zero nested boxes,
 * factual credentials only, reused ChambersSection, and strictly 1 Warm Coral CTA).
 */
export function AboutView({
  data,
  todayDate,
}: {
  data: PublicSiteData;
  todayDate?: string;
}) {
  const { locale, t } = useI18n();
  const { doctor, chambers, scheduleRules, sessions, contents } = data;
  const effectiveToday = todayDate ?? getDhakaTodayDate();

  const [showBmdcInfo, setShowBmdcInfo] = useState(false);
  const [activeTab, setActiveTab] = useState<DossierTab>('qualifications');

  const portraitSrc = doctor.photoUrl || '/images/demo-doctor-portrait.jpg';
  const parsedDegrees = useMemo(
    () => parseDegreeEntries(doctor.degrees[locale]),
    [doctor.degrees, locale],
  );
  const services = useMemo(
    () => contents.filter((item) => item.type === 'service'),
    [contents],
  );

  const dossierTabs: Array<{
    id: DossierTab;
    label: string;
    icon: typeof GraduationCap;
  }> = [
    {
      id: 'qualifications',
      label:
        locale === 'bn'
          ? 'শিক্ষাগত যোগ্যতা ও নিবন্ধন'
          : 'Qualifications & Registration',
      icon: GraduationCap,
    },
    {
      id: 'standards',
      label:
        locale === 'bn'
          ? 'নৈতিক চিকিৎসা ও স্বচ্ছতা'
          : 'Clinical Standards & Ethics',
      icon: ShieldCheck,
    },
    ...(services.length > 0
      ? [
          {
            id: 'focus' as const,
            label:
              locale === 'bn' ? 'চিকিৎসার ফোকাস ক্ষেত্র' : 'Areas of Focus',
            icon: Stethoscope,
          },
        ]
      : []),
  ];

  const standards = [
    {
      icon: Stethoscope,
      title:
        locale === 'bn'
          ? 'প্রমাণভিত্তিক পরামর্শ'
          : 'Evidence-Based Consultation',
      body:
        locale === 'bn'
          ? 'কোনো অতিরঞ্জিত রোগী সংখ্যা বা নিরাময়ের গ্যারান্টি দাবি করা হয় না; প্রতিটি পরামর্শ ক্লিনিক্যাল নির্দেশিকা অনুসরণ করে।'
          : 'No exaggerated patient counts or guaranteed-cure promises; every consultation follows evidence-based clinical guidelines.',
    },
    {
      icon: FileCheck2,
      title:
        locale === 'bn'
          ? 'অগ্রিম ও স্বচ্ছ ফি নীতি'
          : 'Upfront Transparent Fees',
      body:
        locale === 'bn'
          ? 'নতুন ভিজিট, ফলো-আপ এবং রিপোর্ট দেখানোর ফি বুকিংয়ের আগেই প্রতিটি চেম্বারের জন্য স্পষ্টভাবে প্রদর্শিত হয়।'
          : 'New consultation, follow-up, and report-review fees are shown clearly for each chamber before you book.',
    },
    {
      icon: Award,
      title:
        locale === 'bn'
          ? '৭ দিনে ফ্রি রিপোর্ট রিভিউ'
          : '7-Day Free Report Review',
      body:
        locale === 'bn'
          ? 'পরামর্শের পর ৭ দিনের মধ্যে নির্ধারিত ইসিজি বা ল্যাব রিপোর্ট দেখাতে কোনো অতিরিক্ত ফি লাগে না।'
          : 'Returning within 7 days of your visit to review requested ECG or lab reports carries zero additional fee.',
    },
    {
      icon: Lock,
      title:
        locale === 'bn'
          ? 'গোপনীয়তা ও ডেটা সুরক্ষা'
          : 'Privacy-by-Design Safeguards',
      body:
        locale === 'bn'
          ? 'জাতীয় পরিচয়পত্র (NID) সংগ্রহ করা হয় না; আপলোড করা রিপোর্ট ৯০ দিন পর স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়।'
          : 'National ID (NID) is never collected; uploaded lab reports are stored privately and auto-flagged for 90-day removal.',
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-14 px-4 py-8 sm:px-6 sm:py-10">
      {/* Band 1 — Editorial Split Physician Profile */}
      <section
        aria-labelledby="about-doctor-title"
        className="grid gap-6 lg:grid-cols-[290px_1fr] lg:items-start lg:gap-8"
      >
        <figure className="mx-auto w-60 shrink-0 lg:mx-0 lg:w-full">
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
            <figcaption className="mt-2.5 text-center text-xs font-medium text-muted-foreground lg:text-left">
              {locale === 'bn'
                ? 'ডেমো চিকিৎসক পোর্ট্রেট · নমুনা প্রোফাইল'
                : 'DEMO physician portrait · sample profile'}
            </figcaption>
          )}
        </figure>

        <div className="flex flex-col justify-between gap-6 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h1
                id="about-doctor-title"
                className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-[34px]"
              >
                {doctor.name[locale]}
              </h1>
              <p className="text-base font-semibold text-primary sm:text-lg">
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
                <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-primary">
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden={true}
                  />
                  <span>{locale === 'bn' ? 'ডেমো প্রোফাইল' : 'DEMO PROFILE'}</span>
                </span>
              )}

              <button
                type="button"
                aria-expanded={showBmdcInfo}
                onClick={() => setShowBmdcInfo((prev) => !prev)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 font-mono text-xs font-medium text-foreground tabular-nums transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>
                  {locale === 'bn'
                    ? `বিএমডিসি রেজি: ${doctor.bmdcNo}`
                    : `BMDC Reg: ${doctor.bmdcNo}`}
                </span>
                <Info
                  className="h-3.5 w-3.5 shrink-0 text-primary"
                  aria-hidden={true}
                />
              </button>
            </div>

            {showBmdcInfo && (
              <p
                role="status"
                className="mc-stage-enter rounded-xl border border-border bg-muted px-3.5 py-2.5 text-xs leading-relaxed text-foreground"
              >
                {locale === 'bn'
                  ? 'এটি একটি ডেমো BM&DC নম্বর। আসল ডাক্তারের সাইটে এটি সরাসরি অফিসিয়াল বিএমডিসি যাচাইকরণের সাথে যুক্ত থাকবে।'
                  : 'Demo registration placeholder. On live doctor sites, this pill links directly to official BM&DC verification.'}
              </p>
            )}

            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {doctor.bio[locale]}
            </p>
          </div>

          {/* Hairline-divided Quick Facts (zero nested boxes) */}
          <dl className="grid grid-cols-1 gap-4 border-y border-border py-5 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-border">
            <div className="sm:pr-5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Award className="h-4 w-4 text-primary" aria-hidden={true} />
                <span>{t.patient.experienceLabel}</span>
              </dt>
              <dd className="mt-1 text-lg font-bold text-foreground tabular-nums">
                {doctor.experienceYears !== undefined
                  ? locale === 'bn'
                    ? `${formatDigits(doctor.experienceYears, 'bn')} বছর`
                    : `${doctor.experienceYears} years`
                  : '—'}
              </dd>
            </div>

            <div className="sm:px-5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Globe className="h-4 w-4 text-primary" aria-hidden={true} />
                <span>{t.patient.languagesSpokenLabel}</span>
              </dt>
              <dd className="mt-1 text-lg font-bold text-foreground">
                {locale === 'bn' ? 'বাংলা ও ইংরেজি' : 'English & Bangla'}
              </dd>
            </div>

            <div className="sm:pl-5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Stethoscope
                  className="h-4 w-4 text-primary"
                  aria-hidden={true}
                />
                <span>{t.doctor.activeChambersCount}</span>
              </dt>
              <dd className="mt-1 text-lg font-bold text-foreground tabular-nums">
                {formatDigits(chambers.length, locale)}
              </dd>
            </div>
          </dl>

          {/* Primary Action Row — Strictly 1 Warm Coral CTA */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/book"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
            </Link>

            <a
              href="/api/v1/public/card/vcf"
              download
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Download
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn' ? 'কনট্যাক্ট সেভ (.vcf)' : 'Save Contact (.vcf)'}
              </span>
            </a>

            <Link
              href="/card"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <QrCode
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn' ? 'ডিজিটাল কার্ড' : 'Digital QR Card'}
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Band 2 — Interactive Credential & Clinical Approach Dossier */}
      <section aria-labelledby="dossier-heading" className="space-y-5">
        <div className="space-y-1">
          <h2
            id="dossier-heading"
            className="text-xl font-bold text-foreground sm:text-2xl"
          >
            {locale === 'bn'
              ? 'যোগ্যতা, নীতিমালা ও চিকিৎসার ক্ষেত্র'
              : 'Credentials, Ethics & Clinical Approach'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'চিকিৎসকের শিক্ষাগত যোগ্যতা, স্বচ্ছতার অঙ্গীকার ও সেবাসমূহ এক নজরে।'
              : 'Verify qualifications, transparent care standards, and areas of consultation.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={
            locale === 'bn' ? 'প্রোফাইল বিভাগসমূহ' : 'Physician profile sections'
          }
          className="flex flex-wrap items-center gap-2"
        >
          {dossierTabs.map((tab) => {
            const TabIcon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`about-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls="about-dossier-panel"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm ${
                  isSelected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface text-foreground hover:border-primary/40 hover:bg-muted'
                }`}
              >
                <TabIcon className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div
          id="about-dossier-panel"
          role="tabpanel"
          aria-labelledby={`about-tab-${activeTab}`}
          data-testid="about-dossier-panel"
          className={`mc-stage-enter overflow-hidden rounded-2xl border border-border shadow-xs ${
            activeTab === 'standards' ? 'bg-muted' : 'bg-surface'
          }`}
        >
          {activeTab === 'qualifications' && (
            <div className="divide-y divide-border p-5 sm:p-6">
              {parsedDegrees.entries.map((degree, index) => (
                <div
                  key={`${degree}-${index}`}
                  className="flex items-start gap-4 py-4 first:pt-1"
                >
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
                    <GraduationCap className="h-4 w-4" aria-hidden={true} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-base font-bold text-foreground">
                      {degree}
                    </p>
                    <p className="text-xs text-muted-foreground sm:text-sm">
                      {parsedDegrees.note
                        ? locale === 'bn'
                          ? `তালিকাভুক্ত যোগ্যতা · ${parsedDegrees.note}`
                          : `Listed qualification · ${parsedDegrees.note}`
                        : locale === 'bn'
                          ? 'তালিকাভুক্ত মেডিকেল ডিগ্রি'
                          : 'Listed medical qualification'}
                    </p>
                  </div>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 pb-1">
                <div className="flex items-start gap-4">
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
                    <ShieldCheck className="h-4 w-4" aria-hidden={true} />
                  </span>
                  <div className="space-y-0.5">
                    <p className="font-mono text-sm font-bold text-foreground tabular-nums">
                      {locale === 'bn'
                        ? `BM&DC রেজিস্ট্রেশন: ${doctor.bmdcNo}`
                        : `BM&DC Registration: ${doctor.bmdcNo}`}
                    </p>
                    <p className="text-xs text-muted-foreground sm:text-sm">
                      {doctor.isDemo
                        ? locale === 'bn'
                          ? 'শুধুমাত্র প্রদর্শনের জন্য নমুনা রেজিস্ট্রেশন নম্বর।'
                          : 'Synthetic placeholder number for demonstration only.'
                        : locale === 'bn'
                          ? 'সক্রিয় চিকিৎসা নিবন্ধন।'
                          : 'Active medical council registration.'}
                    </p>
                  </div>
                </div>

                <Link
                  href="/services"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-muted px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span>
                    {locale === 'bn' ? 'সেবাসমূহ দেখুন' : 'Explore Services'}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
                </Link>
              </div>
            </div>
          )}

          {activeTab === 'standards' && (
            <div className="grid divide-y divide-border md:grid-cols-2 md:divide-y-0">
              {standards.map((item, index) => {
                const Icon = item.icon;
                const isRightCol = index % 2 === 1;
                const isFirstRow = index < 2;
                return (
                  <div
                    key={item.title}
                    className={`flex items-start gap-3.5 p-5 sm:p-6 ${
                      isRightCol ? 'md:border-l md:border-border' : ''
                    } ${isFirstRow ? 'md:border-b md:border-border' : ''}`}
                  >
                    <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface text-primary shadow-xs">
                      <Icon className="h-4 w-4" aria-hidden={true} />
                    </span>
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-foreground sm:text-base">
                        {item.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                        {item.body}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'focus' && (
            <div className="grid divide-y divide-border md:grid-cols-2 md:divide-y-0">
              {services.map((service, index) => {
                const isRightCol = index % 2 === 1;
                const totalRows = Math.ceil(services.length / 2);
                const currentRow = Math.floor(index / 2);
                const isLastRow = currentRow === totalRows - 1;
                return (
                  <Link
                    key={service.id}
                    href={`/services/${service.slug}`}
                    className={`group flex min-h-[84px] items-start justify-between gap-3 p-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:p-6 ${
                      isRightCol ? 'md:border-l md:border-border' : ''
                    } ${!isLastRow ? 'md:border-b md:border-border' : ''}`}
                  >
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-bold text-foreground group-hover:text-primary sm:text-base">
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
          )}
        </div>
      </section>

      {/* Band 3 — Reused Consistent Chambers Section */}
      <ChambersSection
        chambers={chambers}
        scheduleRules={scheduleRules}
        sessions={sessions}
        todayDate={effectiveToday}
      />

      {/* Band 4 — Calm Closing Resource Row (Zero Coral) */}
      <section aria-label={locale === 'bn' ? 'আরও তথ্য' : 'Helpful resources'}>
        <div className="grid divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-xs md:grid-cols-3 md:divide-x md:divide-y-0">
          <Link
            href="/articles"
            className="group flex items-start gap-3.5 p-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:p-6"
          >
            <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <BookOpen className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-bold text-foreground group-hover:text-primary">
                {locale === 'bn'
                  ? 'স্বাস্থ্য সচেতনতা নির্দেশিকা'
                  : 'Patient Health Guides'}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {locale === 'bn'
                  ? 'প্রেশার মাপা ও পরীক্ষার প্রস্তুতি নিয়ে সহজ গাইড।'
                  : 'Clear guides on BP monitoring and test prep.'}
              </p>
            </div>
            <ArrowRight
              className="mt-1 h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1"
              aria-hidden={true}
            />
          </Link>

          <Link
            href="/card"
            className="group flex items-start gap-3.5 p-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:p-6"
          >
            <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <QrCode className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-bold text-foreground group-hover:text-primary">
                {locale === 'bn'
                  ? 'ডিজিটাল কিউআর ভিজিটিং কার্ড'
                  : 'Digital QR Visiting Card'}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {locale === 'bn'
                  ? 'ফোনে নম্বর ও চেম্বার ঠিকানা এক ট্যাপে সেভ করুন।'
                  : 'Share or save chamber contact details in one tap.'}
              </p>
            </div>
            <ArrowRight
              className="mt-1 h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1"
              aria-hidden={true}
            />
          </Link>

          <Link
            href="/privacy"
            className="group flex items-start gap-3.5 p-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:p-6"
          >
            <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <Lock className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-bold text-foreground group-hover:text-primary">
                {locale === 'bn'
                  ? 'গোপনীয়তা ও ডেটা সুরক্ষা নীতি'
                  : 'Privacy & Data Safeguards'}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {locale === 'bn'
                  ? 'PDPA 2026 অনুসারে আপনার তথ্যের সুরক্ষা।'
                  : 'How patient details and reports stay protected.'}
              </p>
            </div>
            <ArrowRight
              className="mt-1 h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1"
              aria-hidden={true}
            />
          </Link>
        </div>
      </section>
    </div>
  );
}

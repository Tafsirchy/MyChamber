'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Ban,
  CalendarPlus,
  CheckCircle2,
  EyeOff,
  FileText,
  Lock,
  Phone,
  Printer,
  ShieldCheck,
  Tv,
  UserCheck,
} from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import type { PublicDoctor } from './types';

type PolicySectionId =
  | 'data-matrix'
  | 'guardian-consent'
  | 'queue-privacy'
  | 'report-retention'
  | 'patient-rights'
  | 'demo-notice';

/**
 * International-standard Patient Privacy & Trust Center (/privacy):
 * Plain-language At-a-Glance strip, sticky On-This-Page index,
 * Collected vs Never Collected matrix, jargon-free PDPA 2026 policy reader,
 * Print Notice utility, and strictly 1 Warm Coral CTA.
 */
export function PrivacyView({ doctor }: { doctor: PublicDoctor }) {
  const { locale } = useI18n();
  const [activeSection, setActiveSection] =
    useState<PolicySectionId>('data-matrix');

  const tocItems: Array<{ id: PolicySectionId; label: string }> = [
    {
      id: 'data-matrix',
      label:
        locale === 'bn'
          ? 'কী নেওয়া হয় / হয় না'
          : 'Collected vs Never',
    },
    {
      id: 'guardian-consent',
      label:
        locale === 'bn'
          ? '১৮ বছরের কমে সম্মতি'
          : 'Under-18 Consent',
    },
    {
      id: 'queue-privacy',
      label:
        locale === 'bn'
          ? 'ওয়েটিং রুমের গোপনীয়তা'
          : 'Waiting-Room Privacy',
    },
    {
      id: 'report-retention',
      label:
        locale === 'bn'
          ? 'রিপোর্ট ও ৯০-দিন সংরক্ষণ'
          : 'Report Retention',
    },
    {
      id: 'patient-rights',
      label:
        locale === 'bn' ? 'আপনার অধিকার ও যোগাযোগ' : 'Your Rights & Contact',
    },
    {
      id: 'demo-notice',
      label: locale === 'bn' ? 'ডেমো পরিবেশ নোটিশ' : 'Demo Notice',
    },
  ];

  const collectedItems = [
    locale === 'bn'
      ? 'রোগীর নাম ও বয়স (সিরিয়াল ও ১৮+ যাচাইয়ের জন্য)'
      : 'Patient name and age (for serial record and minor-consent checks)',
    locale === 'bn'
      ? 'মোবাইল নম্বর (৪ সংখ্যার OTP ও সিরিয়াল আপডেটের জন্য)'
      : 'Mobile number (for 4-digit OTP and queue delay updates)',
    locale === 'bn'
      ? 'ঐচ্ছিক সংক্ষিপ্ত উপসর্গ নোট'
      : 'Optional brief symptom note (to help prepare consultation)',
    locale === 'bn'
      ? 'স্বেচ্ছায় আপলোড করা ল্যাব বা ইসিজি রিপোর্ট'
      : 'Diagnostic PDFs or images you choose to upload privately',
  ];

  const neverCollectedItems = [
    locale === 'bn'
      ? 'জাতীয় পরিচয়পত্র (NID) বা পাসপোর্ট নম্বর'
      : 'National ID (NID) or passport numbers',
    locale === 'bn'
      ? 'ব্যাংক কার্ড বা অনলাইন পেমেন্ট পিন/তথ্য'
      : 'Bank card numbers or third-party ad tracking profiles',
    locale === 'bn'
      ? 'তৃতীয় পক্ষের মার্কেটিং বা বিজ্ঞাপনে তথ্য বিক্রি'
      : 'Selling or sharing patient phone numbers with marketers',
    locale === 'bn'
      ? 'ওয়েটিং রুমের টিভি স্ক্রিনে রোগীর নাম বা ফোন নম্বর'
      : 'Showing patient names or phone numbers on waiting-room TVs',
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
      {/* Band 1 — Calm Trust Header + At-a-Glance Summary */}
      <section aria-labelledby="privacy-page-title" className="space-y-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-primary">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'PDPA ২০২৬ সুরক্ষা নীতিমালা'
                  : 'PDPA 2026 Safeguards'}
              </span>
            </span>
            <h1
              id="privacy-page-title"
              className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-[34px]"
            >
              {locale === 'bn'
                ? 'গোপনীয়তা ও রোগীর তথ্য সুরক্ষা কেন্দ্র'
                : 'Patient Privacy & Trust Center'}
            </h1>
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? `${doctor.name.bn}-এর চেম্বার প্ল্যাটফর্মে আপনার তথ্য কীভাবে সংরক্ষণ ও সুরক্ষিত রাখা হয় — সহজ ভাষায় তার সম্পূর্ণ বিবরণ।`
                : `Plain-language commitments on how ${doctor.name.en} protects patient details, minor consent, waiting-room privacy, and diagnostic reports.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Link
              href="/book"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Printer
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>{locale === 'bn' ? 'প্রিন্ট করুন' : 'Print Notice'}</span>
            </button>
          </div>
        </div>

        {/* Single-Surface 3-Column Plain-Language Promise Strip */}
        <div className="overflow-hidden rounded-2xl border border-border bg-muted">
          <div className="grid divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
            <div className="flex items-start gap-3.5 p-5 sm:p-6">
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary shadow-xs">
                <Ban className="h-5 w-5" aria-hidden={true} />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">
                  {locale === 'bn'
                    ? 'কোনো NID সংগ্রহ করা হয় না'
                    : 'No NID Collected'}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {locale === 'bn'
                    ? 'শুধু সিরিয়াল ও পরামর্শের জন্য প্রয়োজনীয় ন্যূনতম তথ্য।'
                    : 'Only minimum operational fields are requested for booking.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-5 sm:p-6">
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary shadow-xs">
                <EyeOff className="h-5 w-5" aria-hidden={true} />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">
                  {locale === 'bn'
                    ? 'টিভি স্ক্রিনে শুধু সিরিয়াল নম্বর'
                    : 'Serial-Only Waiting Room TV'}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {locale === 'bn'
                    ? 'রোগীর নাম বা মোবাইল নম্বর কখনোই জনসম্মুখে দেখানো হয় না।'
                    : 'Names and phone numbers never appear on public screens.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-5 sm:p-6">
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary shadow-xs">
                <Lock className="h-5 w-5" aria-hidden={true} />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">
                  {locale === 'bn'
                    ? '৯০ দিনে রিপোর্ট স্বয়ংক্রিয়ভাবে মুছে যায়'
                    : '90-Day Report Auto-Removal'}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {locale === 'bn'
                    ? 'ব্যক্তিগত লিংকে সুরক্ষিত ও প্রতিটি অ্যাক্সেস অডিট লগে রেকর্ড থাকে।'
                    : 'Signed private access with full audit logging on every view.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 2 — Sticky TOC + Clean Hairline Policy Reader */}
      <div className="grid gap-8 lg:grid-cols-[240px_1fr] lg:items-start">
        <nav
          aria-label={locale === 'bn' ? 'এই পাতার সূচি' : 'On this page'}
          className="hidden space-y-1 rounded-2xl border border-border bg-surface p-3 shadow-xs lg:sticky lg:top-24 lg:block print:hidden"
        >
          <p className="px-3 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {locale === 'bn' ? 'বিষয়সূচি' : 'On This Page'}
          </p>
          {tocItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={() => setActiveSection(item.id)}
                className={`flex min-h-[40px] items-center rounded-xl px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isActive
                    ? 'bg-muted font-semibold text-primary'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
          {/* Collected vs Never Collected Matrix */}
          <section
            id="data-matrix"
            aria-labelledby="data-matrix-heading"
            className="scroll-mt-24 space-y-5 p-6 sm:p-8"
          >
            <div className="space-y-1.5">
              <h2
                id="data-matrix-heading"
                className="flex items-center gap-2 text-lg font-bold text-foreground sm:text-xl"
              >
                <ShieldCheck
                  className="h-5 w-5 shrink-0 text-primary"
                  aria-hidden={true}
                />
                <span>
                  {locale === 'bn'
                    ? 'আমরা কী তথ্য নিই এবং কী কখনোই নিই না'
                    : 'What We Collect vs Never Collect'}
                </span>
              </h2>
              <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
                {locale === 'bn'
                  ? 'বাংলাদেশ ব্যক্তিগত তথ্য সুরক্ষা অধ্যাদেশ (PDPA ২০২৬) অনুসরণে শুধুমাত্র চেম্বার পরিচালনার ন্যূনতম তথ্য গ্রহণ করা হয়।'
                  : 'Following data-minimization principles aligned with PDPA 2026, only fields essential to managing your visit are requested.'}
              </p>
            </div>

            <div className="grid gap-5 border-t border-border pt-5 md:grid-cols-2 md:gap-8">
              <div className="space-y-3">
                <p className="text-xs font-semibold tracking-wider text-success uppercase">
                  {locale === 'bn' ? 'যা সংগ্রহ করা হয়' : 'Collected for Your Visit'}
                </p>
                <ul className="space-y-2.5 text-sm text-foreground">
                  {collectedItems.map((entry) => (
                    <li key={entry} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-success"
                        aria-hidden={true}
                      />
                      <span>{entry}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 md:border-l md:border-border md:pl-8">
                <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {locale === 'bn'
                    ? 'যা কখনোই নেওয়া বা করা হয় না'
                    : 'Never Collected or Shared'}
                </p>
                <ul className="space-y-2.5 text-sm text-foreground">
                  {neverCollectedItems.map((entry) => (
                    <li key={entry} className="flex items-start gap-2.5">
                      <Ban
                        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden={true}
                      />
                      <span>{entry}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Under-18 Guardian Consent */}
          <section
            id="guardian-consent"
            aria-labelledby="guardian-consent-heading"
            className="scroll-mt-24 space-y-2.5 p-6 sm:p-8"
          >
            <h2
              id="guardian-consent-heading"
              className="flex items-center gap-2 text-lg font-bold text-foreground sm:text-xl"
            >
              <UserCheck
                className="h-5 w-5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn'
                  ? '১৮ বছরের কম বয়সীদের জন্য অভিভাবকের সম্মতি'
                  : 'Guardian Consent for Patients Under 18'}
              </span>
            </h2>
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? '১৮ বছরের কম বয়সী যেকোনো রোগীর অনলাইন বা ডোর কিউআর সিরিয়াল বুকিংয়ের ক্ষেত্রে পিতা-মাতা বা বৈধ অভিভাবকের স্পষ্ট সম্মতি বাধ্যতামূলক। সম্মতি নিশ্চিত করা না গেলে অপ্রাপ্তবয়স্ক রোগীর বুকিং জমা হয় না।'
                : 'Whenever a patient is under 18 years old, explicit parent or legal guardian consent is mandatory during both online booking and walk-in registration. Submissions cannot proceed without confirmed guardian consent.'}
            </p>
          </section>

          {/* Waiting-Room & Public Queue Display Privacy */}
          <section
            id="queue-privacy"
            aria-labelledby="queue-privacy-heading"
            className="scroll-mt-24 space-y-3 p-6 sm:p-8"
          >
            <h2
              id="queue-privacy-heading"
              className="flex items-center gap-2 text-lg font-bold text-foreground sm:text-xl"
            >
              <EyeOff
                className="h-5 w-5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn'
                  ? 'ওয়েটিং রুম ও পাবলিক কিউ ডিসপ্লে গোপনীয়তা'
                  : 'Waiting-Room & Public Queue Privacy'}
              </span>
            </h2>
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? 'ওয়েটিং রুমের টিভি বা পাবলিক লাইভ কিউ স্ক্রিনে কখনোই রোগীর নাম, বয়স, ফোন নম্বর বা সমস্যার বিবরণ দেখানো হয় না — শুধুমাত্র সিরিয়াল নম্বর প্রদর্শিত হয়। ব্যক্তিগত বুকিং তথ্য কেবলমাত্র রোগীর নিজস্ব এসএমএস ট্র্যাকিং লিংকের মাধ্যমেই দেখা যায়।'
                : 'Public waiting-room TV displays show serial numbers, chamber names, and delay updates only — patient names, ages, and phone numbers are never transmitted to or displayed on public screens. Individual booking details remain behind private per-appointment tracking links.'}
            </p>
            <Link
              href="/queue"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-muted px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Tv className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'পাবলিক সিরিয়াল-অনলি স্ক্রিন দেখুন'
                  : 'View Serial-Only Live Queue'}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
            </Link>
          </section>

          {/* Diagnostic Report Security & Retention */}
          <section
            id="report-retention"
            aria-labelledby="report-retention-heading"
            className="scroll-mt-24 space-y-2.5 p-6 sm:p-8"
          >
            <h2
              id="report-retention-heading"
              className="flex items-center gap-2 text-lg font-bold text-foreground sm:text-xl"
            >
              <FileText
                className="h-5 w-5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn'
                  ? 'রিপোর্ট সংরক্ষণ ও স্বয়ংক্রিয় অপসারণ নীতি'
                  : 'Diagnostic Report Security & 90-Day Retention'}
              </span>
            </h2>
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? 'আপলোডকৃত ল্যাব বা ইসিজি রিপোর্ট (PDF, JPEG, PNG বা WebP — সর্বোচ্চ ৫ MB) সরাসরি পাবলিক ওয়েব ফোল্ডারের বাইরে সুরক্ষিতভাবে সংরক্ষিত হয়। কেবলমাত্র দায়িত্বপ্রাপ্ত চিকিৎসক বা অনুমোদিত সহকারী স্বল্প-মেয়াদি নিরাপদ লিংকের মাধ্যমে তা দেখতে পারেন, প্রতিটি দেখা অডিট লগে লিপিবদ্ধ হয় এবং ৯০ দিন পর স্বয়ংক্রিয়ভাবে মুছে ফেলার জন্য চিহ্নিত থাকে।'
                : 'Uploaded diagnostic files (PDF, JPEG, PNG, or WebP up to 5 MB) are stored outside public web folders and verified by file signature. Access is limited to the treating doctor or explicitly authorized staff via short-lived signed links, every view is recorded in the access audit log, and files are automatically flagged for removal after 90 days.'}
            </p>
          </section>

          {/* Your Rights & Contact */}
          <section
            id="patient-rights"
            aria-labelledby="patient-rights-heading"
            className="scroll-mt-24 space-y-3 p-6 sm:p-8"
          >
            <h2
              id="patient-rights-heading"
              className="flex items-center gap-2 text-lg font-bold text-foreground sm:text-xl"
            >
              <Phone
                className="h-5 w-5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn'
                  ? 'আপনার অধিকার ও যোগাযোগের উপায়'
                  : 'Your Rights & Chamber Privacy Contact'}
              </span>
            </h2>
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? 'আপনি সেশন শুরু হওয়ার আগে যেকোনো সময় আপনার ব্যক্তিগত ট্র্যাকিং লিংক থেকে বুকিং বাতিল করতে পারেন। তথ্য সংশোধন বা মুছে ফেলার অনুরোধের জন্য সরাসরি চেম্বার ডেস্কে ফোন করুন।'
                : 'You may cancel an active appointment directly from your private tracking link before the consultation session begins. To request correction or removal of stored chamber details, contact the chamber desk directly.'}
            </p>
            <a
              href={`tel:${doctor.phone}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
            >
              <Phone className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{doctor.phone}</span>
            </a>
          </section>

          {/* Demonstration Environment Notice */}
          <section
            id="demo-notice"
            aria-labelledby="demo-notice-heading"
            className="scroll-mt-24 bg-muted p-6 sm:p-8"
          >
            <div className="flex items-start gap-3">
              <Lock
                className="mt-0.5 h-5 w-5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <div className="space-y-1.5">
                <h2
                  id="demo-notice-heading"
                  className="text-base font-bold text-foreground sm:text-lg"
                >
                  {locale === 'bn'
                    ? 'ডেমো পরিবেশ সংক্রান্ত ঘোষণা'
                    : 'Demonstration Environment Notice'}
                </h2>
                <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
                  {locale === 'bn'
                    ? `এই সাইটটি (${doctor.bmdcNo}) একটি ইন্টারঅ্যাক্টিভ ডেমো পরিবেশ এবং সার্চ ইঞ্জিনে ইন্ডেক্স করা হয় না (noindex)। প্রকৃত জরুরি চিকিৎসা তথ্য এখানে জমা দেবেন না।`
                    : `This demonstration site (${doctor.bmdcNo}) is excluded from search-engine indexing (noindex, nofollow). Do not submit real emergency medical records on this demo profile.`}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

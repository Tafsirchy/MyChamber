'use client';

import Link from 'next/link';
import { CalendarPlus, EyeOff, FileText, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import type { PublicDoctor } from './types';

/**
 * Bilingual Privacy & PDPA 2026 notice covering guardian consent and queue privacy.
 */
export function PrivacyView({ doctor }: { doctor: PublicDoctor }) {
  const { locale } = useI18n();

  const sections = [
    {
      Icon: ShieldCheck,
      title:
        locale === 'bn'
          ? 'বাংলাদেশ ব্যক্তিগত তথ্য সুরক্ষা অধ্যাদেশ (PDPA ২০২৬) অনুসরণ'
          : 'PDPA 2026 Data Protection Principles',
      body:
        locale === 'bn'
          ? 'শুধুমাত্র চেম্বার সিরিয়াল বুকিং, লাইভ কিউ আপডেট এবং ক্লিনিক্যাল ভিজিট রেকর্ড পরিচালনার জন্যই রোগীর ন্যূনতম তথ্য (নাম, বয়স, মোবাইল নম্বর ও ঐচ্ছিক উপসর্গ) সংগ্রহ করা হয়। বিপণন বা তৃতীয় পক্ষের বিজ্ঞাপনের জন্য কোনো তথ্য ব্যবহার করা হয় না।'
          : 'Only the minimum necessary information (name, age, mobile number, and optional brief complaint) is collected solely for chamber serial booking, queue notifications, and visit continuity. Patient data is never sold or used for third-party marketing.',
    },
    {
      Icon: UserCheck,
      title:
        locale === 'bn'
          ? '১৮ বছরের কম বয়সীদের জন্য অভিভাবকের সম্মতি'
          : 'Guardian Consent for Patients Under 18',
      body:
        locale === 'bn'
          ? '১৮ বছরের কম বয়সী যেকোনো রোগীর সিরিয়াল বুকিংয়ের ক্ষেত্রে পিতা-মাতা বা বৈধ অভিভাবকের স্পষ্ট সম্মতি (Guardian Consent) বাধ্যতামূলক। অভিভাবকের সম্মতি ছাড়া অপ্রাপ্তবয়স্কের বুকিং গ্রহণ করা হয় না।'
          : 'For any patient under 18 years of age, explicit parent or legal guardian consent is mandatory before a serial booking can be submitted. Bookings for minors cannot proceed without verified guardian consent.',
    },
    {
      Icon: EyeOff,
      title:
        locale === 'bn'
          ? 'ওয়েটিং রুম ও পাবলিক কিউ ডিসপ্লে গোপনীয়তা'
          : 'Waiting-Room & Public Queue Display Privacy',
      body:
        locale === 'bn'
          ? 'ওয়েটিং রুমের টিভি বা পাবলিক লাইভ কিউ স্ক্রিনে (/queue) কখনোই রোগীর নাম বা মোবাইল নম্বর দেখানো হয় না — শুধুমাত্র সিরিয়াল নম্বর প্রদর্শিত হয়। ব্যক্তিগত ট্র্যাকিং লিংক (/booking/[token]) কেবলমাত্র রোগীর নিজস্ব কোডের মাধ্যমেই দেখা যায়।'
          : 'Public waiting-room queue displays (/queue) show serial numbers only — patient names and phone numbers are never shown publicly. Individual booking details are accessible only through private per-appointment tracking tokens.',
    },
    {
      Icon: FileText,
      title:
        locale === 'bn'
          ? 'রিপোর্ট সংরক্ষণ ও স্বয়ংক্রিয় অপসারণ নীতি'
          : 'Diagnostic Report Retention & Patient Rights',
      body:
        locale === 'bn'
          ? 'আপলোডকৃত ল্যাব রিপোর্ট নির্ধারিত সংরক্ষণ সময়সীমা শেষে স্বয়ংক্রিয়ভাবে মুছে ফেলার জন্য চিহ্নিত হয় এবং শুধুমাত্র অনুমোদিত চিকিৎসক বা অনুমতিপ্রাপ্ত সহকারী তা দেখতে পারেন। রোগী যেকোনো সময় সেশন পূর্বে বুকিং বাতিল করতে পারেন।'
          : 'Uploaded lab reports carry an explicit retention expiry window (deleteAfter) and are visible only to the treating doctor or explicitly authorized staff with access audit logging. Patients may cancel active bookings directly via their tracking link.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <section aria-labelledby="privacy-page-title" className="space-y-3">
        <h1
          id="privacy-page-title"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
        >
          {locale === 'bn'
            ? 'গোপনীয়তা ও রোগীর তথ্য সুরক্ষা নীতি (PDPA ২০২৬)'
            : 'Privacy & Patient Data Protection Notice (PDPA 2026)'}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          {locale === 'bn'
            ? `${doctor.name.bn} — ডেমো চেম্বার প্ল্যাটফর্মের রোগী তথ্য সুরক্ষা, অভিভাবকের সম্মতি ও কিউ গোপনীয়তা নির্দেশিকা।`
            : `Data protection, under-18 guardian consent, and queue privacy commitments for ${doctor.name.en}.`}
        </p>
      </section>

      <div className="grid gap-4">
        {sections.map((section) => {
          const Icon = section.Icon;
          return (
            <section
              key={section.title}
              className="space-y-2 rounded-2xl border border-border bg-surface p-6"
            >
              <h2 className="flex items-center gap-2 text-base font-bold text-foreground sm:text-lg">
                <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden={true} />
                <span>{section.title}</span>
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {section.body}
              </p>
            </section>
          );
        })}
      </div>

      <section className="rounded-2xl border border-border bg-muted p-6 text-sm text-foreground">
        <div className="flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
          <div className="space-y-1">
            <p className="font-semibold">
              {locale === 'bn'
                ? 'ডেমো পরিবেশ সংক্রান্ত ঘোষণা'
                : 'Demonstration Environment Notice'}
            </p>
            <p className="text-muted-foreground">
              {locale === 'bn'
                ? `এই সাইটটি (${doctor.bmdcNo}) একটি ইন্টারঅ্যাক্টিভ ডেমো পরিবেশ এবং সার্চ ইঞ্জিনে ইন্ডেক্স করা হয় না (noindex)। প্রকৃত জরুরি চিকিৎসা তথ্য এখানে সংরক্ষণ করবেন না।`
                : `This demonstration site (${doctor.bmdcNo}) is marked noindex, nofollow. Do not submit real sensitive medical emergencies on this demo profile.`}
            </p>
          </div>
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
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span>{locale === 'bn' ? 'হোম পেজে ফিরুন' : 'Back to Home'}</span>
        </Link>
      </div>
    </div>
  );
}

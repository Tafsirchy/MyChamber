'use client';

import Link from 'next/link';
import { ArrowLeft, Lock } from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';

/**
 * Bilingual 403 notice shown when a non-doctor staff actor accesses /panel/doctor.
 */
export function DoctorAccessNotice() {
  const { locale } = useI18n();

  return (
    <section
      data-testid="doctor-access-notice"
      className="mx-auto max-w-xl rounded-2xl border border-border bg-surface p-6 text-center shadow-xs sm:p-8"
    >
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted text-foreground">
        <Lock className="h-6 w-6" aria-hidden={true} />
      </span>
      <h1 className="mt-4 text-xl font-bold text-foreground">
        {locale === 'bn'
          ? 'শুধুমাত্র চিকিৎসকের জন্য সংরক্ষিত (৪০৩)'
          : 'Doctor Access Required (403)'}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {locale === 'bn'
          ? 'ডাক্তার ড্যাশবোর্ড ও ব্যক্তিগত ক্লিনিক্যাল নোট শুধুমাত্র চিকিৎসকের জন্য। অনুগ্রহ করে আজকের কিউ বোর্ডে ফিরে যান।'
          : 'The Doctor Dashboard and private clinical notes are restricted to the physician account. Please return to Today Queue.'}
      </p>
      <Link
        href="/panel/today"
        className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
        <span>
          {locale === 'bn' ? 'আজকের কিউ বোর্ডে যান' : 'Back to Today Queue'}
        </span>
      </Link>
    </section>
  );
}

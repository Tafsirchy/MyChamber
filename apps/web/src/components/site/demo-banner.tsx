'use client';

import { ShieldCheck } from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';

/**
 * Calm top banner marking the public site as a clearly labeled DEMO profile (Blueprint §2).
 */
export function DemoBanner({
  bmdcNo,
  isDemo = true,
}: {
  bmdcNo: string;
  isDemo?: boolean;
}) {
  const { locale } = useI18n();

  if (!isDemo) return null;

  return (
    <div
      role="region"
      aria-label={locale === 'bn' ? 'ডেমো প্রোফাইল তথ্য' : 'Demo profile notice'}
      className="border-b border-border bg-muted text-foreground"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 font-semibold tracking-wide text-primary">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'ডেমো প্রোফাইল' : 'DEMO PROFILE'}</span>
          </span>
          <span className="text-muted-foreground">
            {locale === 'bn'
              ? 'মাইচেম্বার ইন্টারঅ্যাক্টিভ ডেমো — শুধুমাত্র নমুনা তথ্য ও সিরিয়াল পরীক্ষা।'
              : 'Interactive MyChamber demonstration — sample schedule and queue data only.'}
          </span>
        </div>
        <span className="font-mono text-xs font-medium text-foreground">
          {locale === 'bn' ? `বিএমডিসি: ${bmdcNo}` : `BMDC: ${bmdcNo}`}
        </span>
      </div>
    </div>
  );
}

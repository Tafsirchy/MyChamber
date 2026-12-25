'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  FileText,
  FileUp,
  Lock,
  Radio,
} from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import { formatBdt, formatDigits, formatTime12h } from '../formatters';

export interface CalmStepsSectionProps {
  currentSerial?: number;
  chamberName?: { en: string; bn: string };
  fees?: { new: number; followUp: number; report: number };
  avgConsultMinutes?: number;
  sessionStartTime?: string;
  sessionEndTime?: string;
}

/**
 * Combination 1 + 2: Expanding Editorial Filmstrip panels fused with
 * timestamped step spines and a Cal.com-inspired live patient ticket artifact.
 */
export function CalmStepsSection({
  currentSerial,
  chamberName,
  fees,
  avgConsultMinutes = 10,
  sessionStartTime,
  sessionEndTime,
}: CalmStepsSectionProps) {
  const { locale } = useI18n();
  // Default open to Step 2 (Live Tracker) so visitors immediately see the signature queue ticket.
  const [activeStepIndex, setActiveStepIndex] = useState(1);

  const liveNow = currentSerial && currentSerial > 0 ? currentSerial : 2;
  const exampleSerial = liveNow + 4;
  const patientsAhead = Math.max(0, exampleSerial - liveNow);
  const estMinutes = patientsAhead * avgConsultMinutes;
  const progressPct = Math.min(
    100,
    Math.max(18, Math.round((liveNow / exampleSerial) * 100)),
  );

  const shortChamberName = useMemo(() => {
    if (!chamberName) {
      return locale === 'bn' ? 'আল-শিফা চেম্বার' : 'Al-Shifa Chamber';
    }
    return chamberName[locale];
  }, [chamberName, locale]);

  const sessionWindowLabel = useMemo(() => {
    if (sessionStartTime && sessionEndTime) {
      return `${formatTime12h(sessionStartTime, locale)} – ${formatTime12h(sessionEndTime, locale)}`;
    }
    return locale === 'bn' ? 'বিকাল ৫:০০ – রাত ৯:০০' : '5:00 PM – 9:00 PM';
  }, [sessionStartTime, sessionEndTime, locale]);

  const resolvedFees = fees ?? { new: 1000, followUp: 600, report: 0 };

  const calmSteps = useMemo(
    () => [
      {
        id: 'step-book',
        num: locale === 'bn' ? '১' : '1',
        time: locale === 'bn' ? '৪:১৫ PM' : '4:15 PM',
        timeCaption:
          locale === 'bn' ? '৪:১৫ PM · বাসায় বসে' : '4:15 PM · At Home',
        spineLabel:
          locale === 'bn' ? 'চেম্বার ও তারিখ' : 'Pick Chamber & Date',
        icon: CalendarCheck2,
        title:
          locale === 'bn'
            ? 'এক মিনিটের কম সময়ে চেম্বার ও তারিখ বেছে নিন'
            : 'Pick chamber & date in under a minute',
        image: '/images/demo-chamber-consultation.jpg',
        imageAlt:
          locale === 'bn'
            ? 'চেম্বার বুকিং ও পরামর্শ কক্ষের প্রিভিউ'
            : 'Calm chamber consultation preview for booking',
        photoBadge:
          locale === 'bn' ? 'তাৎক্ষণিক বুকিং' : 'Instant Booking',
        liveDotColor: 'bg-primary',
        ticketHeader:
          locale === 'bn'
            ? `${shortChamberName} · স্লট প্রিভিউ`
            : `${shortChamberName} · Slot Preview`,
        href: '/schedule',
        linkLabel:
          locale === 'bn' ? 'খোলা সময়সূচি দেখুন' : 'Explore Open Sessions',
      },
      {
        id: 'step-live',
        num: locale === 'bn' ? '২' : '2',
        time: locale === 'bn' ? '৫:২০ PM' : '5:20 PM',
        timeCaption:
          locale === 'bn'
            ? '৫:২০ PM · রওনা হওয়ার আগে'
            : '5:20 PM · Before Leaving',
        spineLabel:
          locale === 'bn' ? 'লাইভ সিরিয়াল ট্র্যাক' : 'Track Live Serial',
        icon: Radio,
        title:
          locale === 'bn'
            ? 'বাসা থেকেই লাইভ সিরিয়াল দেখুন'
            : 'Track live serial from home',
        image: '/images/demo-chamber-waiting.jpg',
        imageAlt:
          locale === 'bn'
            ? 'শান্ত অপেক্ষাগার ও লাইভ কিউ প্রিভিউ'
            : 'Low-stress chamber lounge with live serial tracking',
        photoBadge:
          locale === 'bn'
            ? `এখন চলছে #${formatDigits(liveNow, 'bn')}`
            : `Now Seeing #${liveNow}`,
        liveDotColor: 'bg-success',
        ticketHeader:
          locale === 'bn'
            ? `${shortChamberName} · লাইভ ট্র্যাকার`
            : `${shortChamberName} · Live Tracker`,
        href: '/queue',
        linkLabel: locale === 'bn' ? 'লাইভ কিউ দেখুন' : 'Open Live Queue',
      },
      {
        id: 'step-reports',
        num: locale === 'bn' ? '৩' : '3',
        time: locale === 'bn' ? '৫:৪৫ PM' : '5:45 PM',
        timeCaption:
          locale === 'bn'
            ? '৫:৪৫ PM · পরামর্শের আগে'
            : '5:45 PM · Before Consultation',
        spineLabel:
          locale === 'bn' ? 'রিপোর্ট আপলোড' : 'Upload Lab Reports',
        icon: FileUp,
        title:
          locale === 'bn'
            ? 'আসার আগেই ল্যাব রিপোর্ট আপলোড করুন'
            : 'Upload lab reports before your visit',
        image: '/images/demo-ecg-cardiology-prep.jpg',
        imageAlt:
          locale === 'bn'
            ? 'পরামর্শের আগে ইসিজি ও রিপোর্ট পর্যালোচনা'
            : 'Stethoscope and medical folder ready for report review',
        photoBadge:
          locale === 'bn' ? 'ব্যক্তিগত আপলোড' : 'Private Upload',
        liveDotColor: 'bg-primary',
        ticketHeader:
          locale === 'bn'
            ? `${shortChamberName} · রিপোর্ট ভল্ট`
            : `${shortChamberName} · Report Vault`,
        href: '/articles',
        linkLabel:
          locale === 'bn' ? 'পরীক্ষার প্রস্তুতি জানুন' : 'Read Test Prep Guides',
      },
    ],
    [locale, liveNow, shortChamberName],
  );

  return (
    <section aria-labelledby="calm-steps-heading" className="space-y-6">
      <div className="flex flex-col items-center gap-1.5 text-center">
        <h2
          id="calm-steps-heading"
          className="text-balance text-xl font-bold tracking-tight text-foreground sm:text-2xl lg:text-[28px]"
        >
          {locale === 'bn'
            ? 'মাত্র ৩টি সহজ ধাপে আপনার চেম্বার ভিজিট'
            : 'How Your Chamber Visit Works in 3 Calm Steps'}
        </h2>
        <p className="text-xs font-medium text-muted-foreground sm:text-sm">
          {locale === 'bn'
            ? 'যেকোনো ধাপে ক্লিক করে বুকিং থেকে পরামর্শ পর্যন্ত আপনার ফোনের অভিজ্ঞতা দেখুন।'
            : 'Select any step to preview what patients see on their phone from booking to visit.'}
        </p>
      </div>

      {/* Expanding Editorial Filmstrip */}
      <div
        role="group"
        aria-label={
          locale === 'bn' ? 'চেম্বার ভিজিটের ৩টি ধাপ' : 'Chamber visit steps'
        }
        className="flex flex-col gap-3 lg:min-h-[348px] lg:flex-row lg:items-stretch lg:gap-3.5"
      >
        {calmSteps.map((step, index) => {
          const StepIcon = step.icon;
          const isExpanded = index === activeStepIndex;

          if (!isExpanded) {
            return (
              <button
                key={step.id}
                type="button"
                aria-pressed={false}
                aria-label={`${step.num}. ${step.title}`}
                onClick={() => setActiveStepIndex(index)}
                className={`group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 text-left transition-colors hover:border-primary/50 hover:bg-muted/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:w-[98px] lg:shrink-0 lg:flex-col lg:px-2 lg:py-5 lg:text-center ${
                  index === 0 ? 'bg-muted/75' : 'bg-surface'
                }`}
              >
                <div className="flex items-center gap-3 lg:flex-col lg:gap-1.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground tabular-nums">
                    {step.num}
                  </span>
                  <span className="font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                    {step.time}
                  </span>
                </div>

                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground lg:flex lg:items-center lg:justify-center lg:whitespace-nowrap lg:text-[15px] lg:[writing-mode:vertical-rl] lg:rotate-180">
                  {step.spineLabel}
                </span>

                <StepIcon
                  className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:scale-105"
                  aria-hidden={true}
                />
              </button>
            );
          }

          return (
            <div
              key={step.id}
              data-testid="interactive-step-stage"
              aria-label={step.title}
              className="mc-stage-enter min-w-0 flex-1 rounded-2xl border border-primary bg-surface p-4 shadow-sm sm:p-5"
            >
              <div className="grid h-full gap-4 md:grid-cols-[1.08fr_1fr] md:items-center lg:gap-5">
                {/* Left — Serene Editorial Photo with Live Badge & Timestamp */}
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-muted md:aspect-auto md:h-full md:min-h-[296px]">
                  <img
                    src={step.image}
                    alt={step.imageAlt}
                    className="h-full w-full object-cover"
                  />

                  <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3 py-1 text-xs font-semibold text-foreground shadow-xs">
                    <span
                      className={`mc-live-dot inline-block h-2 w-2 rounded-full ${step.liveDotColor}`}
                      aria-hidden={true}
                    />
                    <span className="tabular-nums">{step.photoBadge}</span>
                  </span>

                  <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3 py-1 text-xs font-medium text-foreground shadow-xs tabular-nums">
                    {step.timeCaption}
                  </span>
                </div>

                {/* Right — Authentic Patient Phone Ticket Artifact */}
                <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
                  <div className="flex items-center justify-between gap-2 bg-primary px-4 py-3 text-primary-foreground">
                    <span className="truncate text-sm font-semibold">
                      {step.ticketHeader}
                    </span>
                    <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums">
                      {locale === 'bn'
                        ? `ধাপ ${step.num}/৩`
                        : `Step ${step.num}/3`}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
                    {step.id === 'step-book' && (
                      <div className="space-y-3.5">
                        <div className="space-y-1">
                          <p className="text-xl font-bold tracking-tight text-foreground sm:text-2xl tabular-nums">
                            {sessionWindowLabel}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {locale === 'bn'
                              ? 'নতুন ও ফলো-আপ স্লট খালি আছে'
                              : 'Open slots available for booking'}
                          </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-background p-2.5 text-center text-xs">
                          <div>
                            <p className="text-muted-foreground">
                              {locale === 'bn' ? 'নতুন' : 'New'}
                            </p>
                            <p className="mt-0.5 font-bold text-foreground tabular-nums">
                              {formatBdt(resolvedFees.new, locale)}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">
                              {locale === 'bn' ? 'ফলো-আপ' : 'Follow-up'}
                            </p>
                            <p className="mt-0.5 font-bold text-foreground tabular-nums">
                              {formatBdt(resolvedFees.followUp, locale)}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">
                              {locale === 'bn' ? 'রিপোর্ট' : 'Report'}
                            </p>
                            <p className="mt-0.5 font-bold text-success tabular-nums">
                              {formatBdt(resolvedFees.report, locale)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-foreground">
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0 text-success"
                            aria-hidden={true}
                          />
                          <span>
                            {locale === 'bn'
                              ? '৪ সংখ্যার OTP যাচাইয়ে তাৎক্ষণিক সিরিয়াল'
                              : 'Confirmed in under 60s via 4-digit OTP'}
                          </span>
                        </div>
                      </div>
                    )}

                    {step.id === 'step-live' && (
                      <div className="space-y-3.5">
                        <div className="space-y-1">
                          <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                            {locale === 'bn'
                              ? `আপনার সিরিয়াল #${formatDigits(exampleSerial, 'bn')}`
                              : `Your Serial #${exampleSerial}`}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {locale === 'bn'
                              ? `এখন ভেতরে #${formatDigits(liveNow, 'bn')} · ব্যক্তিগত লিংক থেকে দেখুন`
                              : `Now seeing #${liveNow} · Live from your booking link`}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <div
                            className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
                            aria-hidden={true}
                          >
                            <div
                              className="h-full rounded-full bg-primary transition-all duration-300"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                            <span>#{formatDigits(1, locale)}</span>
                            <span className="font-semibold text-primary">
                              #{formatDigits(liveNow, locale)}
                            </span>
                            <span>#{formatDigits(exampleSerial, locale)}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-center rounded-full bg-muted px-3 py-1.5 text-center text-xs font-medium text-foreground tabular-nums">
                          {locale === 'bn'
                            ? `সামনে ${formatDigits(patientsAhead, 'bn')} জন · আনুমানিক ~${formatDigits(estMinutes, 'bn')} মি. (সম্ভাব্য)`
                            : `${patientsAhead} ahead · ~${estMinutes} min est. (estimate)`}
                        </div>
                      </div>
                    )}

                    {step.id === 'step-reports' && (
                      <div className="space-y-3.5">
                        <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-3">
                          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
                            <FileText className="h-5 w-5" aria-hidden={true} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-foreground">
                              ECG_Report.pdf
                            </p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {locale === 'bn'
                                ? '১.২ MB · পরামর্শের আগেই সংযুক্ত'
                                : '1.2 MB · Ready before consultation'}
                            </p>
                          </div>
                          <CheckCircle2
                            className="h-5 w-5 shrink-0 text-success"
                            aria-hidden={true}
                          />
                        </div>

                        <div className="flex items-center justify-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-foreground">
                          <Lock
                            className="h-3.5 w-3.5 shrink-0 text-primary"
                            aria-hidden={true}
                          />
                          <span>
                            {locale === 'bn'
                              ? 'সুরক্ষিত সাইনড লিংক · ৭ দিনে রিপোর্ট ফ্রি'
                              : 'Private signed link · 7-day free review'}
                          </span>
                        </div>

                        <p className="text-center text-xs text-muted-foreground">
                          {locale === 'bn'
                            ? 'ডাক্তার আপনার আসার আগেই রিপোর্ট দেখে নিতে পারেন।'
                            : 'Doctor can review recent PDFs or images ahead of your turn.'}
                        </p>
                      </div>
                    )}

                    <Link
                      href={step.href}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-muted px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <span>{step.linkLabel}</span>
                      <ArrowRight
                        className="h-4 w-4 shrink-0"
                        aria-hidden={true}
                      />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

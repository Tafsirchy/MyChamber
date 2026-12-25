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
  ShieldCheck,
  Smartphone,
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
 * Zero-image Interactive Product Filmstrip (Cal.com philosophy: show the real UI,
 * never recycled stock photos). Pairs timestamped vertical spines with a calm
 * editorial explainer and an authentic patient phone ticket artifact.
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
        summary:
          locale === 'bn'
            ? 'ফোন লাইনে বারবার অপেক্ষা না করে সরাসরি উপলব্ধ চেম্বার, ফি ও সময় দেখে নিশ্চিত সিরিয়াল নিন।'
            : 'See open chamber hours, exact fees, and available online quota before confirming your serial — no busy phone lines.',
        reassurance: [
          {
            icon: Smartphone,
            text:
              locale === 'bn'
                ? 'শুধু ৪ সংখ্যার OTP — কোনো পাসওয়ার্ড বা অ্যাপ লাগে না'
                : 'Just a 4-digit OTP — no app install or password required',
          },
          {
            icon: ShieldCheck,
            text:
              locale === 'bn'
                ? 'জাতীয় পরিচয়পত্র (NID) সংগ্রহ করা হয় না'
                : 'Minimal info only — National ID (NID) is never requested',
          },
        ],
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
        summary:
          locale === 'bn'
            ? 'ডাক্তার এখন কত নম্বর রোগী দেখছেন তা রিয়েল-টাইমে জানুন, তাই চেম্বারে অকারণে ঘণ্টার পর ঘণ্টা বসে থাকতে হবে না।'
            : 'Follow the real-time serial number from your SMS tracking link and leave home right when your turn draws near.',
        reassurance: [
          {
            icon: Radio,
            text:
              locale === 'bn'
                ? 'অ্যাসিস্ট্যান্ট Next চাপলেই সাথে সাথে লাইভ আপডেট হয়'
                : 'Updates instantly as the desk advances the queue',
          },
          {
            icon: CheckCircle2,
            text:
              locale === 'bn'
                ? 'কোনো বিলম্ব হলে আনুমানিক সময়সহ স্পষ্ট নোটিশ'
                : 'Transparent delay notice with honest wait-time disclaimer',
          },
        ],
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
        summary:
          locale === 'bn'
            ? 'ইসিজি, ইকো বা রক্তের পরীক্ষার PDF বা ছবি ব্যক্তিগত ট্র্যাকিং লিংক থেকেই সুরক্ষিতভাবে পাঠান।'
            : 'Attach ECG, echo, or blood-test PDFs and images straight from your private booking link ahead of your consultation.',
        reassurance: [
          {
            icon: Lock,
            text:
              locale === 'bn'
                ? 'সাইনড লিংক — ৯০ দিন পর স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়'
                : 'Private signed links with 90-day automatic retention cleanup',
          },
          {
            icon: CheckCircle2,
            text:
              locale === 'bn'
                ? 'শেষ ভিজিটের ৭ দিনের মধ্যে রিপোর্ট দেখানো সম্পূর্ণ ফ্রি'
                : 'Follow-up lab report review is free within 7 days of your visit',
          },
        ],
        ticketHeader:
          locale === 'bn'
            ? `${shortChamberName} · রিপোর্ট ভল্ট`
            : `${shortChamberName} · Report Vault`,
        href: '/articles',
        linkLabel:
          locale === 'bn' ? 'পরীক্ষার প্রস্তুতি জানুন' : 'Read Test Prep Guides',
      },
    ],
    [locale, shortChamberName],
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
            : 'Select any step to preview the real patient workflow from booking to consultation.'}
        </p>
      </div>

      {/* Zero-Photo Expanding Product Filmstrip */}
      <div
        role="group"
        aria-label={
          locale === 'bn' ? 'চেম্বার ভিজিটের ৩টি ধাপ' : 'Chamber visit steps'
        }
        className="flex flex-col gap-3 lg:min-h-[320px] lg:flex-row lg:items-stretch lg:gap-3.5"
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
                  index === 0 ? 'bg-muted/65' : 'bg-surface'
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
              className="mc-stage-enter min-w-0 flex-1 rounded-2xl border border-primary/60 bg-surface p-5 shadow-xs sm:p-6"
            >
              <div className="grid h-full gap-6 md:grid-cols-[1.08fr_1fr] md:items-center">
                {/* Left — Pure Typographic Context & Reassurance (zero recycled photos) */}
                <div className="flex h-full flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground tabular-nums">
                        {step.num}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 font-mono text-xs font-semibold text-primary tabular-nums">
                        {step.timeCaption}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-balance text-xl font-bold leading-snug text-foreground sm:text-2xl">
                        {step.title}
                      </h3>
                      <p className="max-w-[52ch] text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                        {step.summary}
                      </p>
                    </div>

                    <ul className="space-y-2.5 border-t border-border pt-4">
                      {step.reassurance.map((item) => {
                        const ItemIcon = item.icon;
                        return (
                          <li
                            key={item.text}
                            className="flex items-start gap-2.5 text-xs font-medium leading-relaxed text-foreground sm:text-sm"
                          >
                            <ItemIcon
                              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                              aria-hidden={true}
                            />
                            <span>{item.text}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <Link
                    href={step.href}
                    className="inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-xl bg-muted px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span>{step.linkLabel}</span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0"
                      aria-hidden={true}
                    />
                  </Link>
                </div>

                {/* Right — Authentic Patient Phone Ticket Artifact (the real product!) */}
                <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-xs">
                  <div className="flex items-center justify-between gap-2 bg-primary px-4 py-3 text-primary-foreground">
                    <span className="truncate text-sm font-semibold">
                      {step.ticketHeader}
                    </span>
                    <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums">
                      {locale === 'bn'
                        ? `ধাপ ${step.num}/৩`
                        : `Step ${step.num}/3`}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-center gap-4 p-5">
                    {step.id === 'step-book' && (
                      <div className="space-y-4">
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

                        <dl className="grid grid-cols-3 gap-2 border-y border-border py-3 text-center text-xs">
                          <div>
                            <dt className="text-muted-foreground">
                              {locale === 'bn' ? 'নতুন' : 'New'}
                            </dt>
                            <dd className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
                              {formatBdt(resolvedFees.new, locale)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-muted-foreground">
                              {locale === 'bn' ? 'ফলো-আপ' : 'Follow-up'}
                            </dt>
                            <dd className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
                              {formatBdt(resolvedFees.followUp, locale)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-muted-foreground">
                              {locale === 'bn' ? 'রিপোর্ট' : 'Report'}
                            </dt>
                            <dd className="mt-0.5 text-sm font-bold text-success tabular-nums">
                              {resolvedFees.report === 0
                                ? locale === 'bn'
                                  ? 'ফ্রি'
                                  : 'Free'
                                : formatBdt(resolvedFees.report, locale)}
                            </dd>
                          </div>
                        </dl>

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
                      <div className="space-y-4">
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
                      <div className="space-y-4">
                        <div className="flex items-center gap-3 border-b border-border pb-3.5">
                          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
                            <FileText className="h-5 w-5" aria-hidden={true} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-foreground">
                              ECG_Report.pdf
                            </p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {locale === 'bn'
                                ? 'পরামর্শের আগেই সংযুক্ত (PDF / ছবি · সর্বোচ্চ ৫ MB)'
                                : 'Attached ahead of visit (PDF / image · max 5 MB)'}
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

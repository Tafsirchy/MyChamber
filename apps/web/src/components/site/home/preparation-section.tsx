'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import { formatDigits, formatTime12h } from '../formatters';
import type { PublicChamber, PublicDoctor, PublicSession } from '../types';

function formatWhatsappHref(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  const normalized = digits.startsWith('88') ? digits : `88${digits}`;
  return `https://wa.me/${normalized}`;
}

export interface PreparationSectionProps {
  doctor: PublicDoctor;
  todayChamber: PublicChamber | null;
  todaySession: PublicSession | null;
}

export function PreparationSection({
  doctor,
  todayChamber,
  todaySession,
}: PreparationSectionProps) {
  const { locale } = useI18n();
  const [checkedPrepIds, setCheckedPrepIds] = useState<string[]>([]);
  const [exitingPrep, setExitingPrep] = useState<{
    id: string;
    image: string;
    shortTitle: string;
  } | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const whatsappNumber = doctor.whatsapp || doctor.phone;

  const prepChecklist = useMemo(
    () => [
      {
        id: 'prep-rx',
        label:
          locale === 'bn'
            ? 'পূর্বের প্রেসক্রিপশন ও পুরোনো চিকিৎসার কাগজপত্র'
            : 'Previous prescriptions & past discharge notes',
        shortTitle:
          locale === 'bn' ? 'প্রেসক্রিপশন ফোল্ডার' : 'Prescriptions Folder',
        image: '/images/demo-patient-prep-folder.jpg',
        imageAlt:
          locale === 'bn'
            ? 'চেম্বার ভিজিটের প্রস্তুতি ফোল্ডার ও প্রেসক্রিপশন'
            : 'Organized patient folder with previous prescriptions ready for chamber visit',
      },
      {
        id: 'prep-reports',
        label:
          locale === 'bn'
            ? 'সাম্প্রতিক রিপোর্ট (ইসিজি, ইকো, লিপিড বা রক্তের পরীক্ষা)'
            : 'Recent diagnostic reports (ECG, Echo, lipid or blood work)',
        shortTitle:
          locale === 'bn' ? 'ইসিজি ও ল্যাব রিপোর্ট' : 'ECG & Lab Reports',
        image: '/images/demo-ecg-cardiology-prep.jpg',
        imageAlt:
          locale === 'bn'
            ? 'ইসিজি ও সাম্প্রতিক ল্যাব রিপোর্ট পর্যালোচনার প্রস্তুতি'
            : 'Stethoscope and diagnostic report folder ready for cardiology review',
      },
      {
        id: 'prep-meds',
        label:
          locale === 'bn'
            ? 'চলমান সব ওষুধের তালিকা বা প্যাকেটের পরিষ্কার ছবি'
            : 'Current daily medicine list or clear packet photos',
        shortTitle:
          locale === 'bn' ? 'ওষুধ ও বিপি নোটবুক' : 'Medicine & BP Log',
        image: '/images/demo-bp-monitor-guide.jpg',
        imageAlt:
          locale === 'bn'
            ? 'ব্লাড প্রেশার মনিটর ও ওষুধের তালিকা নোটবুক'
            : 'Blood pressure monitor and medicine log notebook on a warm table',
      },
      {
        id: 'prep-time',
        label:
          locale === 'bn'
            ? 'আনুমানিক সিরিয়াল সময়ের ১৫ মিনিট আগে উপস্থিত হওয়া'
            : 'Arrive 15 minutes before your estimated serial window',
        shortTitle:
          locale === 'bn' ? 'শান্ত অপেক্ষাগার ও চেক-ইন' : 'Calm Arrival Window',
        image: '/images/demo-chamber-waiting.jpg',
        imageAlt:
          locale === 'bn'
            ? 'শান্ত চেম্বার অপেক্ষাগারে সময়মতো চেক-ইন'
            : 'Serene chamber waiting lounge ready for timely patient arrival',
      },
      {
        id: 'prep-policy',
        label:
          locale === 'bn'
            ? '৭ দিনে ফ্রি রিপোর্ট রিভিউ (০ টাকা) ও বিলম্ব হলে এসএমএস বার্তা'
            : 'Transparent 7-day free report review & SMS delay assurance',
        shortTitle:
          locale === 'bn' ? 'স্বচ্ছ পরামর্শ ও সহায়তা' : 'Transparent Consultation',
        image: '/images/demo-chamber-consultation.jpg',
        imageAlt:
          locale === 'bn'
            ? 'শান্ত পরামর্শ কক্ষে স্বচ্ছ চিকিৎসা সেবা'
            : 'Private consultation desk prepared for transparent follow-up care',
      },
    ],
    [locale],
  );

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  const activePrepIndex = prepChecklist.findIndex(
    (item) => !checkedPrepIds.includes(item.id),
  );
  const activePrepItem =
    activePrepIndex >= 0 ? prepChecklist[activePrepIndex]! : null;
  const allPrepDone =
    prepChecklist.length > 0 && checkedPrepIds.length >= prepChecklist.length;

  function triggerPrepExit(item: {
    id: string;
    image: string;
    shortTitle: string;
  }) {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
    }
    setExitingPrep(item);
    exitTimerRef.current = setTimeout(() => {
      setExitingPrep(null);
      exitTimerRef.current = null;
    }, 250);
  }

  function togglePrepItem(id: string) {
    const isCurrentlyChecked = checkedPrepIds.includes(id);
    if (!isCurrentlyChecked && activePrepItem && activePrepItem.id === id) {
      triggerPrepExit({
        id: activePrepItem.id,
        image: activePrepItem.image,
        shortTitle: activePrepItem.shortTitle,
      });
    }
    setCheckedPrepIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function resetPrepChecklist() {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    setExitingPrep(null);
    setCheckedPrepIds([]);
  }

  return (
    <section
      aria-labelledby="before-arrive-heading"
      className="grid gap-6 lg:grid-cols-[1.25fr_1fr]"
    >
      <div className="h-full overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
        <div className="grid h-full sm:grid-cols-[0.88fr_1.12fr]">
          {/* Visual Queue Stage: each checked item closes smoothly to reveal the next image until "All done" */}
          <div
            data-testid="prep-image-queue"
            className="relative h-full min-h-[240px] overflow-hidden bg-muted"
          >
            {allPrepDone ? (
              <div
                key="prep-all-done"
                data-testid="prep-all-done"
                className="mc-prep-enter flex h-full min-h-[240px] flex-col items-center justify-center gap-3 bg-[#E8F5EE] p-6 text-center sm:absolute sm:inset-0"
              >
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-success shadow-xs">
                  <CheckCircle2 className="h-6 w-6" aria-hidden={true} />
                </span>
                <div className="space-y-1">
                  <p className="text-lg font-bold text-foreground">
                    {locale === 'bn' ? 'সব প্রস্তুত!' : 'All done!'}
                  </p>
                  <p className="max-w-[24ch] text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    {locale === 'bn'
                      ? 'শান্ত ও নির্বিঘ্ন চেম্বার পরামর্শের জন্য আপনি সম্পূর্ণ প্রস্তুত।'
                      : 'You are all set for a calm, unhurried chamber visit.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetPrepChecklist}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                  <span>
                    {locale === 'bn' ? 'আবার চেক করুন' : 'Reset checklist'}
                  </span>
                </button>
              </div>
            ) : activePrepItem ? (
              <div
                key={activePrepItem.id}
                className="mc-prep-enter relative h-full min-h-[240px] w-full sm:absolute sm:inset-0"
              >
                <img
                  src={activePrepItem.image}
                  alt={activePrepItem.imageAlt}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-xl border border-border bg-surface/95 px-3 py-2 text-xs shadow-xs">
                  <span className="truncate font-semibold text-foreground">
                    {activePrepItem.shortTitle}
                  </span>
                  <span className="shrink-0 font-mono font-semibold text-primary tabular-nums">
                    {locale === 'bn'
                      ? `${formatDigits(activePrepIndex + 1, 'bn')}/${formatDigits(prepChecklist.length, 'bn')}`
                      : `${activePrepIndex + 1}/${prepChecklist.length}`}
                  </span>
                </div>
              </div>
            ) : null}

            {/* Exiting card layer — plays close animation when user checks the current image's item */}
            {exitingPrep && (
              <div
                key={`exit-${exitingPrep.id}`}
                aria-hidden={true}
                className="mc-prep-exit pointer-events-none absolute inset-0 z-10 overflow-hidden bg-muted"
              >
                <img
                  src={exitingPrep.image}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-foreground/20">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface text-success shadow-sm">
                    <Check className="h-5 w-5" />
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex h-full flex-col justify-center space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="before-arrive-heading"
                className="text-lg font-bold text-foreground sm:text-xl"
              >
                {locale === 'bn'
                  ? 'চেম্বারে আসার আগে প্রস্তুতি'
                  : 'Before You Arrive'}
              </h2>
              <span
                data-testid="prep-progress-pill"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums transition-colors ${
                  allPrepDone
                    ? 'bg-[#E8F5EE] text-success'
                    : 'bg-muted text-primary'
                }`}
              >
                {allPrepDone
                  ? locale === 'bn'
                    ? 'সব প্রস্তুত (৫/৫)'
                    : 'All done (5/5)'
                  : locale === 'bn'
                    ? `${formatDigits(checkedPrepIds.length, 'bn')}/${formatDigits(prepChecklist.length, 'bn')} প্রস্তুত`
                    : `${checkedPrepIds.length}/${prepChecklist.length} ready`}
              </span>
            </div>

            <div
              className="space-y-1.5"
              role="group"
              aria-label={
                locale === 'bn'
                  ? 'প্রস্তুতি তালিকা'
                  : 'Visit preparation checklist'
              }
            >
              {prepChecklist.map((item) => {
                const checked = checkedPrepIds.includes(item.id);
                const isNextInQueue = activePrepItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => togglePrepItem(item.id)}
                    className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      checked
                        ? 'border-transparent bg-muted/60 text-muted-foreground'
                        : isNextInQueue
                          ? 'border-primary/45 bg-muted/30 font-medium text-foreground'
                          : 'border-transparent text-foreground hover:bg-muted/40'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked
                          ? 'border-primary bg-primary text-primary-foreground'
                          : isNextInQueue
                            ? 'border-primary/60 bg-surface text-transparent'
                            : 'border-border bg-surface text-transparent'
                      }`}
                      aria-hidden={true}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className={checked ? 'line-through' : ''}>
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <aside
        aria-labelledby="direct-assistance-heading"
        className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-muted p-6"
      >
        <div className="space-y-2">
          <h2
            id="direct-assistance-heading"
            className="text-lg font-bold text-foreground sm:text-xl"
          >
            {locale === 'bn'
              ? 'সরাসরি সহায়তা ও ডিজিটাল ভিজিটিং কার্ড'
              : 'Direct Assistance & Digital Visiting Card'}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {locale === 'bn'
              ? 'প্রবীণ রোগী বা অভিভাবকরা অনলাইন ফর্ম ছাড়াই সরাসরি ফোন বা হোয়াটসঅ্যাপে যোগাযোগ করতে পারেন, অথবা ডিজিটাল কার্ড সেভ করতে পারেন।'
              : 'Prefer calling instead of an online form? Senior patients and guardians can reach the desk directly or save our digital QR card.'}
          </p>
        </div>

        {/* Single-Surface Digital Visiting Card Details + Desk Reassurance (zero nested box) */}
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-sm font-bold text-foreground">
                {doctor.name[locale]}
              </p>
              <p className="truncate text-xs font-medium text-primary">
                {doctor.specialty[locale]}
              </p>
              <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {locale === 'bn'
                  ? `বিএমডিসি: ${doctor.bmdcNo}`
                  : `BMDC: ${doctor.bmdcNo}`}
              </p>
            </div>
            <Link
              href="/card"
              aria-label={
                locale === 'bn'
                  ? 'ডিজিটাল কিউআর ভিজিটিং কার্ড দেখুন'
                  : 'Open digital QR visiting card'
              }
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-primary transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <QrCode className="h-5 w-5" aria-hidden={true} />
            </Link>
          </div>

          {todayChamber && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <MapPin
                  className="h-3.5 w-3.5 shrink-0 text-primary"
                  aria-hidden={true}
                />
                <span className="font-medium text-foreground">
                  {todayChamber.name[locale]}
                </span>
              </span>
              {todaySession && (
                <span className="inline-flex items-center gap-1">
                  <Clock
                    className="h-3.5 w-3.5 shrink-0 text-primary"
                    aria-hidden={true}
                  />
                  <span className="tabular-nums">
                    {formatTime12h(todaySession.startTime, locale)} –{' '}
                    {formatTime12h(todaySession.endTime, locale)}
                  </span>
                </span>
              )}
            </div>
          )}

          <ul className="space-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
            <li className="flex items-start gap-2">
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn'
                  ? 'ফোনে অ্যাসিস্ট্যান্টের মাধ্যমে সিরিয়ালে কোনো ওটিপি লাগে না।'
                  : 'No OTP required when booking by phone with the desk.'}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CalendarCheck2
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn'
                  ? 'ফোন, ওয়াক-ইন ও অনলাইন — সব সিরিয়াল একই ক্রমে চলে।'
                  : 'Phone, walk-in, and online serials share one unified queue.'}
              </span>
            </li>
          </ul>

          <div className="border-t border-border pt-2">
            <a
              href="/api/v1/public/card/vcf"
              download
              className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'ফোনে কনট্যাক্ট সেভ করুন (.vcf)'
                  : 'Save chamber contact to phone (.vcf)'}
              </span>
            </a>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <a
            href={`tel:${doctor.phone}`}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Phone className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span className="tabular-nums">
              {locale === 'bn'
                ? `চেম্বারে কল করুন (${doctor.phone})`
                : `Call Chamber (${doctor.phone})`}
            </span>
          </a>

          <div className="grid gap-2 sm:grid-cols-2">
            <a
              href={formatWhatsappHref(whatsappNumber)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <MessageCircle
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>{locale === 'bn' ? 'হোয়াটসঅ্যাপ' : 'WhatsApp'}</span>
            </a>

            <Link
              href="/card"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <QrCode
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn' ? 'ডিজিটাল কিউআর কার্ড' : 'Digital QR Card'}
              </span>
            </Link>
          </div>
        </div>
      </aside>
    </section>
  );
}

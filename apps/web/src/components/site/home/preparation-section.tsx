'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  MapPin,
  MessageCircle,
  Phone,
  Pill,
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

/**
 * Zero-image Interactive Visit Readiness Checklist + Direct Assistance Aside.
 * Eliminates all 5 recycled stock photos in favor of fast-loading typography,
 * distinct item icons, a hairline progress bar, and a 1-tap Copy List action
 * so guardians can share packing notes with elderly parents on WhatsApp.
 */
export function PreparationSection({
  doctor,
  todayChamber,
  todaySession,
}: PreparationSectionProps) {
  const { locale } = useI18n();
  const [checkedPrepIds, setCheckedPrepIds] = useState<string[]>([]);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const whatsappNumber = doctor.whatsapp || doctor.phone;

  const prepChecklist = useMemo(
    () => [
      {
        id: 'prep-rx',
        icon: FileText,
        label:
          locale === 'bn'
            ? 'পূর্বের প্রেসক্রিপশন ও পুরোনো চিকিৎসার কাগজপত্র'
            : 'Previous prescriptions & past discharge notes',
        hint:
          locale === 'bn'
            ? 'সর্বশেষ ৬–১২ মাসের ফাইল সাথে রাখুন।'
            : 'Bring records from the past 6–12 months if available.',
      },
      {
        id: 'prep-reports',
        icon: Activity,
        label:
          locale === 'bn'
            ? 'সাম্প্রতিক রিপোর্ট (ইসিজি, ইকো, লিপিড বা রক্তের পরীক্ষা)'
            : 'Recent diagnostic reports (ECG, Echo, lipid or blood work)',
        hint:
          locale === 'bn'
            ? 'আসার আগে বুকিং লিংকেও PDF/ছবি আপলোড করা যাবে।'
            : 'You can also upload PDFs/photos early via your booking link.',
      },
      {
        id: 'prep-meds',
        icon: Pill,
        label:
          locale === 'bn'
            ? 'চলমান সব ওষুধের তালিকা বা প্যাকেটের পরিষ্কার ছবি'
            : 'Current daily medicine list or clear packet photos',
        hint:
          locale === 'bn'
            ? 'ডোজ ও সকাল/রাতের সময়সহ নোট করলে সময় বাঁচে।'
            : 'Include exact doses and morning/evening timing.',
      },
      {
        id: 'prep-time',
        icon: Clock,
        label:
          locale === 'bn'
            ? 'আনুমানিক সিরিয়াল সময়ের ১৫ মিনিট আগে উপস্থিত হওয়া'
            : 'Arrive 15 minutes before your estimated serial window',
        hint:
          locale === 'bn'
            ? 'বাসা থেকে রওনা হওয়ার আগে লাইভ কিউ দেখে নিন।'
            : 'Check your live serial tracker right before leaving home.',
      },
      {
        id: 'prep-policy',
        icon: ShieldCheck,
        label:
          locale === 'bn'
            ? '৭ দিনে ফ্রি রিপোর্ট রিভিউ (০ টাকা) ও বিলম্ব হলে এসএমএস বার্তা'
            : 'Transparent 7-day free report review & SMS delay assurance',
        hint:
          locale === 'bn'
            ? 'একই সমস্যায় নির্ধারিত দিনে রিপোর্ট দেখাতে কোনো ফি নেই।'
            : 'No extra fee when returning within 7 days to review lab reports.',
      },
    ],
    [locale],
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const doneCount = checkedPrepIds.length;
  const totalCount = prepChecklist.length;
  const allPrepDone = totalCount > 0 && doneCount >= totalCount;
  const progressPct =
    totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  function togglePrepItem(id: string) {
    setCheckedPrepIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function resetPrepChecklist() {
    setCheckedPrepIds([]);
  }

  async function handleCopyChecklist() {
    const heading =
      locale === 'bn'
        ? `${doctor.name.bn} — চেম্বারে আসার আগে প্রস্তুতি তালিকা:`
        : `${doctor.name.en} — Before You Arrive Checklist:`;
    const lines = prepChecklist.map((item) => {
      const mark = checkedPrepIds.includes(item.id) ? '[x]' : '[ ]';
      return `${mark} ${item.label}`;
    });
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${heading}\n${lines.join('\n')}`);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopyState('idle');
      copyTimerRef.current = null;
    }, 2400);
  }

  return (
    <section
      aria-labelledby="before-arrive-heading"
      className="grid gap-6 lg:grid-cols-[1.28fr_1fr] lg:items-stretch"
    >
      {/* Left — Zero-Image Interactive Readiness Checklist */}
      <div className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2
                id="before-arrive-heading"
                className="text-lg font-bold text-foreground sm:text-xl"
              >
                {locale === 'bn'
                  ? 'চেম্বারে আসার আগে প্রস্তুতি'
                  : 'Before You Arrive'}
              </h2>
              <p className="text-xs text-muted-foreground sm:text-sm">
                {locale === 'bn'
                  ? 'প্রয়োজনীয় কাগজগুলো টিক দিন বা পরিবারের জন্য তালিকাটি কপি করুন।'
                  : 'Tick off items as you pack, or copy the list to share with family.'}
              </p>
            </div>

            <span
              data-testid="prep-progress-pill"
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition-colors ${
                allPrepDone
                  ? 'bg-[#E8F5EE] text-success'
                  : 'bg-muted text-primary'
              }`}
            >
              {allPrepDone && (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              )}
              <span>
                {allPrepDone
                  ? locale === 'bn'
                    ? 'সব প্রস্তুত (৫/৫)'
                    : 'All done (5/5)'
                  : locale === 'bn'
                    ? `${formatDigits(doneCount, 'bn')}/${formatDigits(totalCount, 'bn')} প্রস্তুত`
                    : `${doneCount}/${totalCount} ready`}
              </span>
            </span>
          </div>

          {/* Crisp Hairline Progress Bar */}
          <div className="flex items-center gap-3">
            <div
              className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={
                locale === 'bn' ? 'প্রস্তুতির অগ্রগতি' : 'Preparation progress'
              }
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  allPrepDone ? 'bg-success' : 'bg-primary'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="shrink-0 font-mono text-xs font-semibold text-muted-foreground tabular-nums">
              {formatDigits(progressPct, locale)}%
            </span>
          </div>

          {/* Hairline-Divided Interactive Checklist (zero photos, distinct clinical icons) */}
          <div
            className="divide-y divide-border border-y border-border"
            role="group"
            aria-label={
              locale === 'bn'
                ? 'প্রস্তুতি তালিকা'
                : 'Visit preparation checklist'
            }
          >
            {prepChecklist.map((item) => {
              const ItemIcon = item.icon;
              const checked = checkedPrepIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => togglePrepItem(item.id)}
                  className={`flex min-h-[56px] w-full items-start gap-3 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary ${
                    checked ? 'opacity-70' : 'hover:bg-muted/35'
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      checked
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-surface text-transparent'
                    }`}
                    aria-hidden={true}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>

                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span
                      className={`block text-sm font-medium leading-snug ${
                        checked
                          ? 'text-muted-foreground line-through'
                          : 'text-foreground'
                      }`}
                    >
                      {item.label}
                    </span>
                    <span className="block text-xs leading-relaxed text-muted-foreground">
                      {item.hint}
                    </span>
                  </span>

                  <ItemIcon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      checked ? 'text-muted-foreground' : 'text-primary'
                    }`}
                    aria-hidden={true}
                  />
                </button>
              );
            })}
          </div>

          {allPrepDone && (
            <div
              data-testid="prep-all-done"
              role="status"
              className="mc-stage-enter flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#E8F5EE] px-4 py-3 text-sm text-foreground"
            >
              <span className="flex items-center gap-2 font-semibold text-success">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>
                  {locale === 'bn'
                    ? 'সব প্রস্তুত! শান্ত পরামর্শের জন্য আপনি তৈরি।'
                    : 'All done! You are ready for a calm chamber visit.'}
                </span>
              </span>
            </div>
          )}
        </div>

        {/* Utility Actions Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyChecklist}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {copyState === 'copied' ? (
                <>
                  <Check className="h-4 w-4 text-success" aria-hidden={true} />
                  <span>{locale === 'bn' ? 'তালিকা কপি হয়েছে' : 'List copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-primary" aria-hidden={true} />
                  <span>
                    {locale === 'bn' ? 'তালিকা কপি করুন' : 'Copy checklist'}
                  </span>
                </>
              )}
            </button>

            {doneCount > 0 && (
              <button
                type="button"
                onClick={resetPrepChecklist}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <RotateCcw className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                <span>
                  {locale === 'bn' ? 'আবার চেক করুন' : 'Reset checklist'}
                </span>
              </button>
            )}
          </div>

          <p
            role="status"
            aria-live="polite"
            className={
              copyState === 'failed'
                ? 'text-xs font-medium text-[var(--danger)]'
                : 'sr-only'
            }
          >
            {copyState === 'copied'
              ? locale === 'bn'
                ? 'প্রস্তুতি তালিকা ক্লিপবোর্ডে কপি হয়েছে।'
                : 'Checklist copied to clipboard.'
              : copyState === 'failed'
                ? locale === 'bn'
                  ? 'কপি করা যায়নি।'
                  : 'Unable to copy on this browser.'
                : ''}
          </p>
        </div>
      </div>

      {/* Right — Single-Surface Soft Mint Direct Assistance Aside */}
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

        {/* Single-Surface Digital Visiting Card Details + Desk Reassurance */}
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

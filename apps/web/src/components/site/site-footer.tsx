'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Download,
  Globe,
  History,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import type { PublicDoctor } from './types';

/**
 * Extracts a clean booking tracking token from either a raw token string
 * or a pasted `/booking/<token>` / full URL link.
 */
export function extractBookingToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const bookingPathMatch = /\/booking\/([^/?#\s]+)/i.exec(trimmed);
  if (bookingPathMatch?.[1]) {
    try {
      return decodeURIComponent(bookingPathMatch[1]);
    } catch {
      return bookingPathMatch[1];
    }
  }

  return trimmed.replace(/^#/, '').split(/[?#\s]/)[0] ?? '';
}

const LAST_TOKEN_STORAGE_KEY = 'mychamber_last_booking_token';

/**
 * Option 1: Deep Ink Teal (#0B3B40) closing footer inspired by Anthropic & Cal.com,
 * featuring an interactive returning-patient serial tracker with last-token quick-resume,
 * 1-click phone copy with graceful fallback, vCard save link, responsive mobile accordions,
 * locale toggle, and smooth back-to-top control.
 */
export function SiteFooter({ doctor }: { doctor: PublicDoctor }) {
  const { locale, toggleLocale, t } = useI18n();
  const router = useRouter();

  const [tokenInput, setTokenInput] = useState('');
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [lastToken, setLastToken] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [openMobileGroup, setOpenMobileGroup] = useState<'patients' | 'clinic' | null>(
    null,
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LAST_TOKEN_STORAGE_KEY);
      if (saved && /^[a-zA-Z0-9_-]{4,}$/.test(saved)) {
        setLastToken(saved);
      }
    } catch {
      // Ignore storage access errors in private browsing modes
    }
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const patientLinks = [
    { href: '/', label: locale === 'bn' ? 'হোম' : 'Home' },
    { href: '/schedule', label: locale === 'bn' ? 'সময়সূচি' : 'Schedule' },
    { href: '/services', label: locale === 'bn' ? 'সেবাসমূহ' : 'Services' },
    { href: '/articles', label: locale === 'bn' ? 'স্বাস্থ্য বার্তা' : 'Articles' },
    { href: '/queue', label: locale === 'bn' ? 'লাইভ কিউ টিভি' : 'Live Queue' },
    { href: '/card', label: locale === 'bn' ? 'ডিজিটাল কার্ড' : 'Digital Card' },
  ];

  const clinicLinks = [
    { href: '/about', label: locale === 'bn' ? 'ডাক্তার পরিচিতি' : 'About' },
    { href: '/privacy', label: locale === 'bn' ? 'গোপনীয়তা নীতি' : 'Privacy' },
    { href: '/panel/login', label: locale === 'bn' ? 'স্টাফ প্যানেল' : 'Staff Panel' },
  ];

  function handleTrackSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = extractBookingToken(tokenInput);
    if (!cleaned || cleaned.length < 4 || !/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
      setTokenError(
        locale === 'bn'
          ? 'সঠিক বুকিং টোকেন বা SMS ট্র্যাকিং লিংক দিন।'
          : 'Enter a valid booking token or paste your SMS tracking link.',
      );
      return;
    }
    setTokenError(null);
    try {
      window.localStorage.setItem(LAST_TOKEN_STORAGE_KEY, cleaned);
    } catch {
      // Ignore storage errors
    }
    setLastToken(cleaned);
    router.push(`/booking/${encodeURIComponent(cleaned)}`);
  }

  async function handleCopyPhone() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(doctor.phone);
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
    }, 2600);
  }

  function handleBackToTop() {
    if (typeof window === 'undefined') return;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  }

  return (
    <footer className="bg-foreground pb-24 text-white md:pb-10">
      <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
        {/* Top Interactive Strip — Returning Patient Quick Track */}
        <div className="flex flex-col gap-5 border-b border-white/15 pb-9 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <h2 className="text-lg font-bold tracking-tight text-white sm:text-xl">
              {locale === 'bn'
                ? 'আগেই বুক করেছেন? লাইভ সিরিয়াল দেখুন'
                : 'Already booked? Track your serial'}
            </h2>
            <p className="text-sm text-[#CBE0DD]">
              {locale === 'bn'
                ? 'এসএমএস-এ পাওয়া বুকিং টোকেন বা সম্পূর্ণ লিংক নিচে পেস্ট করুন।'
                : 'Paste your booking token or SMS tracking link to jump straight to live status.'}
            </p>
          </div>

          <form
            onSubmit={handleTrackSubmit}
            noValidate
            className="w-full max-w-md space-y-2"
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <label htmlFor="footer-booking-token" className="sr-only">
                {locale === 'bn'
                  ? 'বুকিং টোকেন বা ট্র্যাকিং লিংক'
                  : 'Booking token or tracking link'}
              </label>
              <div className="relative flex flex-1">
                <input
                  id="footer-booking-token"
                  type="text"
                  value={tokenInput}
                  onChange={(e) => {
                    setTokenInput(e.target.value);
                    if (tokenError) setTokenError(null);
                  }}
                  placeholder={
                    locale === 'bn'
                      ? 'টোকেন বা /booking/... লিংক দিন'
                      : 'Paste token or /booking/... link'
                  }
                  aria-invalid={Boolean(tokenError)}
                  aria-describedby={tokenError ? 'footer-token-error' : undefined}
                  className="min-h-[44px] w-full rounded-xl border border-white/25 bg-white/10 py-2 pl-3.5 pr-10 text-sm text-white placeholder:text-white/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                />
                {tokenInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setTokenInput('');
                      setTokenError(null);
                    }}
                    aria-label={
                      locale === 'bn' ? 'ইনপুট মুছুন' : 'Clear tracking input'
                    }
                    className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <X className="h-4 w-4" aria-hidden={true} />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-muted px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>{locale === 'bn' ? 'সিরিয়াল দেখুন' : 'Track'}</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
              </button>
            </div>
            {tokenError && (
              <p
                id="footer-token-error"
                role="alert"
                className="text-xs font-medium text-[#F9D486]"
              >
                {tokenError}
              </p>
            )}
            {lastToken && !tokenError && (
              <div className="flex items-center gap-2 pt-0.5">
                <Link
                  href={`/booking/${encodeURIComponent(lastToken)}`}
                  data-testid="footer-resume-token"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-[#CBE0DD] transition-colors hover:bg-white/20 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <History className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>
                    {locale === 'bn'
                      ? 'শেষ ট্র্যাক করা সিরিয়াল দেখুন'
                      : 'Resume last tracked serial'}
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0" aria-hidden={true} />
                </Link>
              </div>
            )}
          </form>
        </div>

        {/* Middle 3-Column Navigation & Utilities */}
        <div className="grid gap-10 py-10 md:grid-cols-[1.25fr_1.3fr_1fr]">
          {/* Column 1 — Identity & 1-Click Contact */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/"
                  className="text-lg font-bold text-white underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {doctor.name[locale]}
                </a>
                {doctor.isDemo && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-[#CBE0DD]">
                    <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden={true} />
                    <span>{locale === 'bn' ? 'ডেমো' : 'DEMO'}</span>
                  </span>
                )}
              </div>
              <p className="text-sm text-[#CBE0DD]">{doctor.degrees[locale]}</p>
              <p className="font-mono text-xs text-white/70 tabular-nums">
                {locale === 'bn'
                  ? `বিএমডিসি রেজি: ${doctor.bmdcNo}`
                  : `BMDC Reg: ${doctor.bmdcNo}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`tel:${doctor.phone}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-sm font-semibold text-white tabular-nums transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Phone className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{doctor.phone}</span>
              </a>

              <button
                type="button"
                onClick={handleCopyPhone}
                aria-label={
                  locale === 'bn' ? 'ফোন নম্বর কপি করুন' : 'Copy phone number'
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-transparent px-3 py-2 text-xs font-semibold text-[#CBE0DD] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {copyState === 'copied' ? (
                  <>
                    <Check className="h-4 w-4 shrink-0 text-[#86D9A5]" aria-hidden={true} />
                    <span>{locale === 'bn' ? 'কপি হয়েছে' : 'Copied'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0" aria-hidden={true} />
                    <span>{locale === 'bn' ? 'কপি' : 'Copy'}</span>
                  </>
                )}
              </button>
            </div>
            <p
              role="status"
              aria-live="polite"
              className={
                copyState === 'failed'
                  ? 'text-xs font-medium text-[#F9D486]'
                  : 'sr-only'
              }
            >
              {copyState === 'copied'
                ? locale === 'bn'
                  ? 'ফোন নম্বর কপি হয়েছে।'
                  : 'Chamber phone number copied.'
                : copyState === 'failed'
                  ? locale === 'bn'
                    ? 'কপি করা যায়নি — সরাসরি নম্বরে ট্যাপ করে কল করুন।'
                    : 'Copy unavailable — tap the phone number to call directly.'
                  : ''}
            </p>

            <a
              href="/api/v1/public/card/vcf"
              download
              className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[#CBE0DD] underline-offset-4 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'ফোনে কনট্যাক্ট সেভ করুন (.vcf)'
                  : 'Save chamber contact (.vcf)'}
              </span>
            </a>
          </div>

          {/* Column 2 — Grouped Navigation (accordion on mobile <md, expanded grid on md+) */}
          <div className="divide-y divide-white/15 border-y border-white/15 md:grid md:grid-cols-2 md:gap-6 md:divide-y-0 md:border-y-0">
            <div>
              <h2 className="hidden mb-3 text-xs font-semibold tracking-wider text-white/65 uppercase md:block">
                {locale === 'bn' ? 'রোগীদের জন্য' : 'For Patients'}
              </h2>
              <button
                type="button"
                aria-expanded={openMobileGroup === 'patients'}
                aria-controls="footer-patients-links"
                onClick={() =>
                  setOpenMobileGroup((prev) =>
                    prev === 'patients' ? null : 'patients',
                  )
                }
                className="flex min-h-[48px] w-full items-center justify-between py-2 text-left text-xs font-semibold tracking-wider text-white/80 uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:hidden"
              >
                <span>{locale === 'bn' ? 'রোগীদের জন্য' : 'For Patients'}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                    openMobileGroup === 'patients' ? 'rotate-180' : ''
                  }`}
                  aria-hidden={true}
                />
              </button>
              <ul
                id="footer-patients-links"
                className={`space-y-1 pb-3 text-sm md:block md:pb-0 ${
                  openMobileGroup === 'patients' ? 'block' : 'hidden'
                }`}
              >
                {patientLinks.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#CBE0DD] underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:min-h-[40px]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="hidden mb-3 text-xs font-semibold tracking-wider text-white/65 uppercase md:block">
                {locale === 'bn' ? 'চেম্বার ও নীতি' : 'Chamber & Legal'}
              </h2>
              <button
                type="button"
                aria-expanded={openMobileGroup === 'clinic'}
                aria-controls="footer-clinic-links"
                onClick={() =>
                  setOpenMobileGroup((prev) =>
                    prev === 'clinic' ? null : 'clinic',
                  )
                }
                className="flex min-h-[48px] w-full items-center justify-between py-2 text-left text-xs font-semibold tracking-wider text-white/80 uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:hidden"
              >
                <span>
                  {locale === 'bn' ? 'চেম্বার ও নীতি' : 'Chamber & Legal'}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                    openMobileGroup === 'clinic' ? 'rotate-180' : ''
                  }`}
                  aria-hidden={true}
                />
              </button>
              <ul
                id="footer-clinic-links"
                className={`space-y-1 pb-3 text-sm md:block md:pb-0 ${
                  openMobileGroup === 'clinic' ? 'block' : 'hidden'
                }`}
              >
                {clinicLinks.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#CBE0DD] underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:min-h-[40px]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Column 3 — Emergency Notice & Controls */}
          <div className="space-y-4">
            <div className="space-y-2">
              <h2 className="text-xs font-semibold tracking-wider text-white/65 uppercase">
                {locale === 'bn' ? 'জরুরি নির্দেশনা' : 'Clinical Notice'}
              </h2>
              <p className="text-sm leading-relaxed text-[#CBE0DD]">
                {locale === 'bn'
                  ? 'জরুরি চিকিৎসা প্রয়োজনে অনলাইন সিরিয়ালের অপেক্ষা না করে নিকটস্থ হাসপাতালের জরুরি বিভাগে যোগাযোগ করুন।'
                  : 'In a medical emergency, do not wait for an online serial — contact the nearest hospital emergency department immediately.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={toggleLocale}
                aria-label={
                  locale === 'en' ? 'Switch to Bangla' : 'Switch to English'
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Globe className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{locale === 'en' ? 'বাংলা' : 'EN'}</span>
              </button>

              <button
                type="button"
                onClick={handleBackToTop}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-transparent px-3.5 py-2 text-xs font-semibold text-[#CBE0DD] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>{locale === 'bn' ? 'উপরে যান' : 'Back to top'}</span>
                <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Privacy Bar */}
        <div className="flex flex-col gap-2 border-t border-white/15 pt-6 text-xs text-white/70 sm:flex-row sm:items-center sm:justify-between">
          <p>{t.patient.footerRights}</p>
          <p>
            {locale === 'bn'
              ? 'ব্যক্তিগত ডেটা সুরক্ষা নীতিমালা (PDPA 2026) অনুসরণে নির্মিত ডেমো সাইট'
              : 'Demo chamber built with PDPA 2026 privacy-by-design safeguards'}
          </p>
        </div>
      </div>
    </footer>
  );
}

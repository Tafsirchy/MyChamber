'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  Globe,
  Phone,
  ShieldCheck,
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

/**
 * Option 1: Deep Ink Teal (#0B3B40) closing footer inspired by Anthropic & Cal.com,
 * featuring an interactive returning-patient serial tracker, 1-click phone copy,
 * vCard save link, grouped navigation, locale toggle, and smooth back-to-top control.
 */
export function SiteFooter({ doctor }: { doctor: PublicDoctor }) {
  const { locale, toggleLocale, t } = useI18n();
  const router = useRouter();

  const [tokenInput, setTokenInput] = useState('');
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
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
    router.push(`/booking/${encodeURIComponent(cleaned)}`);
  }

  async function handleCopyPhone() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(doctor.phone);
      }
      setCopiedPhone(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedPhone(false);
        copyTimerRef.current = null;
      }, 2200);
    } catch {
      setCopiedPhone(false);
    }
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
                className="min-h-[44px] flex-1 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-sm text-white placeholder:text-white/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              />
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
          </form>
        </div>

        {/* Middle 3-Column Navigation & Utilities */}
        <div className="grid gap-10 py-10 md:grid-cols-[1.25fr_1.3fr_1fr]">
          {/* Column 1 — Identity & 1-Click Contact */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold text-white">
                  {doctor.name[locale]}
                </span>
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
                {copiedPhone ? (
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

          {/* Column 2 — Grouped Navigation */}
          <div className="grid grid-cols-2 gap-6">
            <div>
              <h2 className="mb-3 text-xs font-semibold tracking-wider text-white/65 uppercase">
                {locale === 'bn' ? 'রোগীদের জন্য' : 'For Patients'}
              </h2>
              <ul className="space-y-1 text-sm">
                {patientLinks.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-[40px] items-center rounded-md px-1 text-[#CBE0DD] underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="mb-3 text-xs font-semibold tracking-wider text-white/65 uppercase">
                {locale === 'bn' ? 'চেম্বার ও নীতি' : 'Chamber & Legal'}
              </h2>
              <ul className="space-y-1 text-sm">
                {clinicLinks.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-[40px] items-center rounded-md px-1 text-[#CBE0DD] underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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

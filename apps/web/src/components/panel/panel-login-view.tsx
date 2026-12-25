'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  ClipboardList,
  Globe,
  Loader2,
  Lock,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import type { Chamber } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge } from '@/components/site/booking-mode-badge';
import type { Actor, DemoAccountDescriptor } from '@/server/adapters/types';

export interface PanelLoginViewProps {
  accounts: DemoAccountDescriptor[];
  chambers: Chamber[];
  currentActor: Actor | null;
}

/**
 * International Split Clinical Staff Portal sign-in (/panel/login):
 * Ink Teal (#0B3B40) security anchor paired with a clean single-surface
 * horizontal role picker (zero nested boxes, zero Coral buttons, E2E compatible).
 */
export function PanelLoginView({
  accounts,
  chambers,
  currentActor,
}: PanelLoginViewProps) {
  const { locale, toggleLocale } = useI18n();
  const router = useRouter();
  const [loadingAccountId, setLoadingAccountId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const chamberMap = new Map(chambers.map((c) => [c.id, c]));

  async function handleLogin(accountId: string) {
    setLoadingAccountId(accountId);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/v1/panel/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId }),
      });

      const payload = (await response.json()) as {
        authenticated?: boolean;
        error?: { message?: string };
      };

      if (!response.ok || !payload.authenticated) {
        setErrorMessage(
          payload.error?.message ??
            (locale === 'bn'
              ? 'লগইন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not sign in. Please try again.'),
        );
        return;
      }

      router.push('/panel/today');
      router.refresh();
    } catch {
      setErrorMessage(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে লগইন ব্যর্থ হয়েছে।'
          : 'Network error while signing in. Please try again.',
      );
    } finally {
      setLoadingAccountId(null);
    }
  }

  function getCapabilitySummary(
    account: DemoAccountDescriptor,
    scopedChambers: Chamber[],
  ): string {
    if (account.role === 'doctor') {
      return locale === 'bn'
        ? 'সকল চেম্বার অ্যানালিটিক্স, ব্যক্তিগত ভিজিট নোট, সময়সূচি, ছুটি ও থিম স্টুডিও'
        : 'Cross-chamber overview, private visit notes, schedule, leave & theme studio';
    }
    const hasFull = scopedChambers.some((c) => c.bookingMode === 'full');
    if (hasFull) {
      return locale === 'bn'
        ? 'লাইভ কিউ বোর্ড, ওয়াক-ইন, ডোর কিউআর অনুমোদন, প্রিন্ট ও রিমাইন্ডার'
        : 'Live queue board, walk-ins, Door QR approvals, print sheet & reminders';
    }
    return locale === 'bn'
      ? 'অনলাইন কোটা কিউ বোর্ড, ডোর কিউআর অনুমোদন ও দৈনিক প্রিন্ট তালিকা'
      : 'Online quota queue board, Door QR approvals & daily print roster';
  }

  return (
    <div className="grid min-h-dvh w-full bg-background lg:grid-cols-[minmax(340px,40%)_1fr]">
      {/* Left Panel — Ink Teal Clinical Workspace Anchor */}
      <aside className="flex flex-col justify-between gap-8 bg-foreground px-6 py-8 text-white sm:px-10 sm:py-10 lg:px-12 lg:py-12">
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Stethoscope className="h-5 w-5" aria-hidden={true} />
              </span>
              <span className="flex flex-col">
                <span className="text-base font-bold leading-tight">
                  {locale === 'bn' ? 'মাইচেম্বার ডেস্ক' : 'MyChamber Desk'}
                </span>
                <span className="text-xs text-[#CBE0DD]">
                  {locale === 'bn' ? 'ক্লিনিক্যাল পোর্টাল' : 'Clinical Portal'}
                </span>
              </span>
            </a>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-[#CBE0DD]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'ডেমো প্যানেল' : 'DEMO PANEL'}</span>
            </span>
          </div>

          <div className="max-w-md space-y-3">
            <h2 className="text-balance text-2xl font-bold leading-snug tracking-tight text-white sm:text-3xl">
              {locale === 'bn'
                ? 'দৈনন্দিন চেম্বার পরিচালনার নিরাপদ ওয়ার্কস্পেস'
                : 'Quiet, role-scoped operations for your daily chamber'}
            </h2>
            <p className="text-sm leading-relaxed text-[#CBE0DD] sm:text-base">
              {locale === 'bn'
                ? 'রিয়েল-টাইম সিরিয়াল পরিচালনা, রোগীর প্রাইভেট রিপোর্ট দেখা এবং সময়সূচি নিয়ন্ত্রণের জন্য পৃথক স্টাফ প্রবেশাধিকার।'
                : 'Dedicated staff access for live serial calls, Door QR approvals, private medical report review, and multi-chamber scheduling.'}
            </p>
          </div>

          <ul className="space-y-4 border-t border-white/15 pt-7 text-sm">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#CBE0DD]">
                <Building2 className="h-4 w-4" aria-hidden={true} />
              </span>
              <div className="space-y-0.5">
                <p className="font-semibold text-white">
                  {locale === 'bn'
                    ? 'চেম্বার-ভিত্তিক প্রবেশাধিকার'
                    : 'Chamber-Scoped Access'}
                </p>
                <p className="text-xs leading-relaxed text-[#CBE0DD]">
                  {locale === 'bn'
                    ? 'সহকারীরা শুধুমাত্র তাঁদের নির্ধারিত চেম্বারের কিউ দেখতে পান।'
                    : 'Assistants only view and operate their assigned chamber queue.'}
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#CBE0DD]">
                <ClipboardList className="h-4 w-4" aria-hidden={true} />
              </span>
              <div className="space-y-0.5">
                <p className="font-semibold text-white">
                  {locale === 'bn'
                    ? 'অডিট-লগড মেডিকেল ফাইল'
                    : 'Audit-Logged Medical Files'}
                </p>
                <p className="text-xs leading-relaxed text-[#CBE0DD]">
                  {locale === 'bn'
                    ? 'ল্যাব রিপোর্ট ও প্রেসক্রিপশনের প্রতিটি অ্যাক্সেস লগে সংরক্ষিত থাকে।'
                    : 'Every lab report and prescription view is recorded automatically.'}
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#CBE0DD]">
                <Lock className="h-4 w-4" aria-hidden={true} />
              </span>
              <div className="space-y-0.5">
                <p className="font-semibold text-white">
                  {locale === 'bn'
                    ? 'নিরাপদ HttpOnly সেশন কুকি'
                    : 'Signed HttpOnly Session'}
                </p>
                <p className="text-xs leading-relaxed text-[#CBE0DD]">
                  {locale === 'bn'
                    ? 'কোনো আসল রোগীর পাসওয়ার্ড বা সংবেদনশীল তথ্য এখানে সংরক্ষিত নেই।'
                    : 'Local signed demo session cookie — no real credentials stored.'}
                </p>
              </div>
            </li>
          </ul>
        </div>

        <div className="border-t border-white/15 pt-5">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-2 text-sm font-semibold text-[#CBE0DD] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>
              {locale === 'bn' ? 'পাবলিক সাইটে ফিরুন' : 'Back to Public Site'}
            </span>
          </Link>
        </div>
      </aside>

      {/* Right Panel — Warm White Calm Role Picker (zero nested boxes, zero Coral) */}
      <main className="flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-10 lg:px-14 lg:py-12">
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={toggleLocale}
            aria-label={
              locale === 'en' ? 'Switch to Bangla' : 'Switch to English'
            }
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Globe className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
            <span>{locale === 'en' ? 'বাংলা' : 'EN'}</span>
          </button>
        </div>

        <div className="mx-auto my-8 w-full max-w-2xl space-y-6">
          <div className="space-y-2">
            <h1 className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {locale === 'bn'
                ? 'মাইচেম্বার স্টাফ প্যানেল লগইন'
                : 'MyChamber Staff Panel Sign-In'}
            </h1>
            <p className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? 'এক-ক্লিকে ডেমো ভূমিকা নির্বাচন করে চেম্বার-ভিত্তিক কিউ ডেস্ক বা ডক্টর ড্যাশবোর্ডে প্রবেশ করুন।'
                : 'Choose a demonstration role below to enter the chamber-scoped queue desk or doctor dashboard.'}
            </p>
          </div>

          {currentActor ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted px-5 py-3.5">
              <div className="text-sm text-foreground">
                <span className="font-semibold">
                  {locale === 'bn' ? 'বর্তমানে সাইন-ইন:' : 'Currently signed in:'}
                </span>{' '}
                <span>{currentActor.name}</span>
              </div>
              <Link
                href="/panel/today"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>
                  {locale === 'bn'
                    ? 'আজকের কিউতে যান'
                    : 'Continue to Today Queue'}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
              </Link>
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#B3261E]/30 bg-[#FDECEC] px-4 py-3 text-sm text-[var(--danger)]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden={true}
              />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {/* Single-Surface Horizontal Role Picker (zero wasted empty gaps) */}
          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            {accounts.map((account) => {
              const isDoctor = account.role === 'doctor';
              const isLoading = loadingAccountId === account.accountId;
              const scopedChambers = account.chamberIds
                .map((id) => chamberMap.get(id))
                .filter((c): c is Chamber => Boolean(c));

              return (
                <article
                  key={account.accountId}
                  className="flex flex-col gap-4 p-5 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:p-6"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span
                      className={`mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        isDoctor
                          ? 'bg-foreground text-white'
                          : 'bg-muted text-primary'
                      }`}
                    >
                      {isDoctor ? (
                        <Stethoscope className="h-5 w-5" aria-hidden={true} />
                      ) : (
                        <UserCheck className="h-5 w-5" aria-hidden={true} />
                      )}
                    </span>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-foreground">
                            {locale === 'bn' ? account.labelBn : account.labelEn}
                          </h2>
                          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                            {isDoctor
                              ? locale === 'bn'
                                ? 'চিকিৎসক'
                                : 'Doctor'
                              : locale === 'bn'
                                ? 'সহকারী'
                                : 'Assistant'}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-foreground/85">
                          {account.name}
                        </p>
                      </div>

                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {getCapabilitySummary(account, scopedChambers)}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {scopedChambers.map((chamber) => (
                          <span
                            key={chamber.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground"
                          >
                            <Building2
                              className="h-3 w-3 shrink-0 text-primary"
                              aria-hidden={true}
                            />
                            <span>{chamber.name[locale]}</span>
                          </span>
                        ))}
                        {!isDoctor && scopedChambers[0] && (
                          <BookingModeBadge
                            mode={scopedChambers[0].bookingMode}
                            locale={locale}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={loadingAccountId !== null}
                    onClick={() => void handleLogin(account.accountId)}
                    className={`inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto ${
                      isDoctor
                        ? 'bg-primary text-primary-foreground hover:opacity-95'
                        : 'border border-border bg-muted text-primary hover:bg-primary hover:text-primary-foreground'
                    }`}
                  >
                    {isLoading ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden={true}
                        />
                        <span>
                          {locale === 'bn' ? 'প্রবেশ করছে...' : 'Signing in...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>
                          {locale === 'bn'
                            ? 'এক-ক্লিকে প্রবেশ করুন'
                            : 'Sign In as Role'}
                        </span>
                        <ArrowRight className="h-4 w-4" aria-hidden={true} />
                      </>
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        </div>

        <footer className="text-center text-xs text-muted-foreground">
          {locale === 'bn'
            ? 'নিরাপদ ডেমো সেশন কুকি (HttpOnly) — শুধুমাত্র প্রদর্শনীর জন্য।'
            : 'MyChamber Demo · Signed local HttpOnly session · No real patient credentials stored.'}
        </footer>
      </main>
    </div>
  );
}

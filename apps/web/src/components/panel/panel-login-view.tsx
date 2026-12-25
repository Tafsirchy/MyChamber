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
 * Non-scrollable Split Clinical Staff Portal sign-in (/panel/login):
 * Designed to fit 100% above the fold on standard laptops (1280x620+) with
 * zero nested boxes, zero Coral buttons, and full E2E selector compatibility.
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
        ? 'ড্যাশবোর্ড, নোট, শিডিউল ও থিম'
        : 'Overview, notes, schedule & theme';
    }
    const hasFull = scopedChambers.some((c) => c.bookingMode === 'full');
    if (hasFull) {
      return locale === 'bn'
        ? 'লাইভ কিউ, ওয়াক-ইন ও প্রিন্ট'
        : 'Live queue, walk-ins & print';
    }
    return locale === 'bn'
      ? 'কোটা কিউ, ডোর কিউআর ও প্রিন্ট'
      : 'Quota queue, Door QR & print';
  }

  return (
    <div className="grid min-h-dvh w-full bg-background lg:h-dvh lg:grid-cols-[minmax(320px,38%)_1fr] lg:overflow-hidden">
      {/* Left Panel — Compact Ink Teal Clinical Workspace Anchor */}
      <aside className="flex min-w-0 flex-col justify-between gap-6 bg-foreground px-6 py-6 text-white sm:px-8 lg:h-dvh lg:px-10 lg:py-8">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <a
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Stethoscope className="h-5 w-5" aria-hidden={true} />
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-bold leading-tight sm:text-base">
                  {locale === 'bn' ? 'মাইচেম্বার ডেস্ক' : 'MyChamber Desk'}
                </span>
                <span className="text-[11px] text-[#CBE0DD]">
                  {locale === 'bn' ? 'ক্লিনিক্যাল পোর্টাল' : 'Clinical Portal'}
                </span>
              </span>
            </a>

            <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#CBE0DD]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'ডেমো' : 'DEMO PANEL'}</span>
            </span>
          </div>

          <div className="space-y-2">
            <h2 className="text-balance text-xl font-bold leading-snug tracking-tight text-white sm:text-2xl">
              {locale === 'bn'
                ? 'দৈনন্দিন চেম্বার পরিচালনার নিরাপদ ওয়ার্কস্পেস'
                : 'Quiet, role-scoped operations for your daily chamber'}
            </h2>
            <p className="text-xs leading-relaxed text-[#CBE0DD] sm:text-sm">
              {locale === 'bn'
                ? 'লাইভ সিরিয়াল, ডোর কিউআর অনুমোদন, রিপোর্ট ও সময়সূচির জন্য পৃথক স্টাফ প্রবেশাধিকার।'
                : 'Dedicated staff access for live serials, Door QR approvals, private reports, and schedules.'}
            </p>
          </div>

          <ul className="space-y-3 border-t border-white/15 pt-5 text-xs sm:text-sm">
            <li className="flex items-center gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#CBE0DD]">
                <Building2 className="h-4 w-4" aria-hidden={true} />
              </span>
              <span className="font-medium text-white">
                {locale === 'bn'
                  ? 'চেম্বার-ভিত্তিক সীমিত প্রবেশাধিকার'
                  : 'Chamber-scoped assistant access'}
              </span>
            </li>

            <li className="flex items-center gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#CBE0DD]">
                <ClipboardList className="h-4 w-4" aria-hidden={true} />
              </span>
              <span className="font-medium text-white">
                {locale === 'bn'
                  ? 'অডিট-লগড মেডিকেল ফাইল ভিউ'
                  : 'Audit-logged lab & prescription views'}
              </span>
            </li>

            <li className="flex items-center gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#CBE0DD]">
                <Lock className="h-4 w-4" aria-hidden={true} />
              </span>
              <span className="font-medium text-white">
                {locale === 'bn'
                  ? 'নিরাপদ HttpOnly ডেমো সেশন কুকি'
                  : 'Signed HttpOnly demo session cookie'}
              </span>
            </li>
          </ul>
        </div>

        <div className="border-t border-white/15 pt-4">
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

      {/* Right Panel — Fits Cleanly Inside One Laptop Viewport */}
      <main className="flex min-w-0 flex-col justify-between gap-4 px-4 py-5 sm:px-8 lg:h-dvh lg:overflow-y-auto lg:px-12 lg:py-7">
        <div className="mx-auto flex w-full min-w-0 max-w-2xl flex-1 flex-col justify-center gap-4">
          {/* Single Inline Header Row (Title + Locale Toggle) */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="text-balance text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {locale === 'bn'
                  ? 'মাইচেম্বার স্টাফ প্যানেল লগইন'
                  : 'MyChamber Staff Panel Sign-In'}
              </h1>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {locale === 'bn'
                  ? 'এক-ক্লিকে ডেমো ভূমিকা নির্বাচন করে প্যানেলে প্রবেশ করুন।'
                  : 'Choose a demo role below to open the queue desk or doctor dashboard.'}
              </p>
            </div>

            <button
              type="button"
              onClick={toggleLocale}
              aria-label={
                locale === 'en' ? 'Switch to Bangla' : 'Switch to English'
              }
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Globe className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
              <span>{locale === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>
          </div>

          {currentActor ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-muted px-4 py-2.5">
              <p className="text-xs text-foreground sm:text-sm">
                <span className="font-semibold">
                  {locale === 'bn' ? 'বর্তমানে সাইন-ইন:' : 'Signed in:'}
                </span>{' '}
                <span>{currentActor.name}</span>
              </p>
              <Link
                href="/panel/today"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>
                  {locale === 'bn'
                    ? 'আজকের কিউতে যান'
                    : 'Continue to Today Queue'}
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              </Link>
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2.5 text-xs text-[var(--danger)] sm:text-sm"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden={true}
              />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {/* Compact Single-Surface Horizontal Role Picker */}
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
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-4"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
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

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h2 className="text-sm font-bold text-foreground sm:text-base">
                          {locale === 'bn' ? account.labelBn : account.labelEn}
                        </h2>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-primary">
                          {isDoctor
                            ? locale === 'bn'
                              ? 'চিকিৎসক'
                              : 'Doctor'
                            : locale === 'bn'
                              ? 'সহকারী'
                              : 'Assistant'}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-foreground/80 sm:truncate">
                        {account.name} ·{' '}
                        <span className="font-normal text-muted-foreground">
                          {getCapabilitySummary(account, scopedChambers)}
                        </span>
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {isDoctor ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
                            <Building2
                              className="h-3 w-3 shrink-0 text-primary"
                              aria-hidden={true}
                            />
                            <span>
                              {locale === 'bn'
                                ? `${scopedChambers.length}টি চেম্বার (আল-শিফা, কেয়ারপ্লাস, কুমিল্লা)`
                                : `${scopedChambers.length} chambers · Al-Shifa, CarePlus & Cumilla`}
                            </span>
                          </span>
                        ) : (
                          scopedChambers.map((chamber) => (
                            <span
                              key={chamber.id}
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground"
                            >
                              <Building2
                                className="h-3 w-3 shrink-0 text-primary"
                                aria-hidden={true}
                              />
                              <span>{chamber.name[locale]}</span>
                            </span>
                          ))
                        )}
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
                    className={`inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:text-sm ${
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
                            ? 'প্রবেশ করুন'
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

        <footer className="text-center text-[11px] text-muted-foreground">
          {locale === 'bn'
            ? 'নিরাপদ ডেমো সেশন কুকি (HttpOnly) — শুধুমাত্র প্রদর্শনীর জন্য।'
            : 'MyChamber Demo · Signed local HttpOnly session · No real patient credentials stored.'}
        </footer>
      </main>
    </div>
  );
}

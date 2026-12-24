'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Globe,
  Loader2,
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
 * One-click Demo Role authentication screen for Doctor and chamber-scoped Assistants.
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

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-between px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>
            {locale === 'bn' ? 'পাবলিক সাইটে ফিরুন' : 'Back to Public Site'}
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1.5 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'ডেমো প্যানেল' : 'DEMO PANEL'}</span>
          </span>

          <button
            type="button"
            onClick={toggleLocale}
            aria-label={
              locale === 'en' ? 'Switch to Bangla' : 'Switch to English'
            }
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Globe className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{locale === 'en' ? 'বাংলা' : 'EN'}</span>
          </button>
        </div>
      </header>

      <main className="my-8 space-y-6">
        <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-8">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {locale === 'bn'
                ? 'মাইচেম্বার স্টাফ প্যানেল লগইন'
                : 'MyChamber Staff Panel Sign-In'}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? 'এক-ক্লিকে ডেমো ভূমিকা নির্বাচন করে চেম্বার-ভিত্তিক কিউ ডেস্ক এবং ড্যাশবোর্ড পরীক্ষা করুন।'
                : 'Select a demonstration role below to open the chamber-scoped queue desk or doctor dashboard with one click.'}
            </p>
          </div>

          {currentActor ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted px-4 py-3">
              <div className="text-sm text-foreground">
                <span className="font-semibold">
                  {locale === 'bn' ? 'বর্তমানে সাইন-ইন:' : 'Currently signed in:'}
                </span>{' '}
                <span>{currentActor.name}</span>
              </div>
              <Link
                href="/panel/today"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>
                  {locale === 'bn' ? 'আজকের কিউতে যান' : 'Continue to Today Queue'}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
              </Link>
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-4 py-3 text-sm text-[var(--danger)]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden={true}
              />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {accounts.map((account) => {
              const isDoctor = account.role === 'doctor';
              const isLoading = loadingAccountId === account.accountId;
              const scopedChambers = account.chamberIds
                .map((id) => chamberMap.get(id))
                .filter((c): c is Chamber => Boolean(c));

              return (
                <article
                  key={account.accountId}
                  className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 transition-colors hover:border-primary/50"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-primary">
                        {isDoctor ? (
                          <Stethoscope className="h-5 w-5" aria-hidden={true} />
                        ) : (
                          <UserCheck className="h-5 w-5" aria-hidden={true} />
                        )}
                      </span>
                      <span className="rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-semibold text-foreground">
                        {isDoctor
                          ? locale === 'bn'
                            ? 'চিকিৎসক'
                            : 'Doctor'
                          : locale === 'bn'
                            ? 'সহকারী'
                            : 'Assistant'}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-base font-bold text-foreground">
                        {locale === 'bn' ? account.labelBn : account.labelEn}
                      </h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {account.name}
                      </p>
                    </div>

                    <div className="space-y-2 border-t border-border pt-3">
                      <p className="text-xs font-semibold text-muted-foreground">
                        {locale === 'bn'
                          ? 'অনুমোদিত চেম্বার:'
                          : 'Chamber Access:'}
                      </p>
                      <ul className="space-y-1.5">
                        {scopedChambers.map((chamber) => (
                          <li
                            key={chamber.id}
                            className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-foreground"
                          >
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <Building2
                                className="h-3.5 w-3.5 shrink-0 text-primary"
                                aria-hidden={true}
                              />
                              <span>{chamber.name[locale]}</span>
                            </span>
                            <BookingModeBadge
                              mode={chamber.bookingMode}
                              locale={locale}
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={loadingAccountId !== null}
                    onClick={() => void handleLogin(account.accountId)}
                    className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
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
        </section>
      </main>

      <footer className="text-center text-xs text-muted-foreground">
        {locale === 'bn'
          ? 'নিরাপদ ডেমো সেশন কুকি (HttpOnly) — শুধুমাত্র প্রদর্শনীর জন্য।'
          : 'Signed local HttpOnly demo session cookie — no real patient credentials stored.'}
      </footer>
    </div>
  );
}

'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Banknote,
  Building2,
  CalendarClock,
  CalendarOff,
  ClipboardList,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  Palette,
  Printer,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Chamber } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import type { Actor } from '@/server/adapters/types';

export interface PanelShellProps {
  actor: Actor;
  chambers: Chamber[];
  selectedChamberId?: string | null;
  onSelectChamber?: (chamberId: string) => void;
  children: ReactNode;
}

/**
 * Low-glare White & Soft Mint staff shell with chamber-scoped navigation, role-gated links, and EN/বাংলা toggle.
 */
export function PanelShell({
  actor,
  chambers,
  selectedChamberId,
  onSelectChamber,
  children,
}: PanelShellProps) {
  const { locale, toggleLocale } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const isDoctor = actor.role === 'doctor' || actor.role === 'super_admin';

  // Enforce chamber scoping in UI regardless of caller list
  const allowedChambers = chambers.filter((chamber) =>
    actor.role === 'assistant'
      ? actor.chamberIds.includes(chamber.id)
      : actor.chamberIds.length === 0 || actor.chamberIds.includes(chamber.id),
  );

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/v1/panel/auth/logout', { method: 'POST' });
      router.push('/panel/login');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5FAF8] text-foreground print:min-h-0 print:bg-white">
      <header className="sticky top-0 z-30 border-b border-border bg-surface print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              {isDoctor ? (
                <Stethoscope className="h-5 w-5" aria-hidden={true} />
              ) : (
                <UserCheck className="h-5 w-5" aria-hidden={true} />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-bold text-foreground sm:text-base">
                  {locale === 'bn' ? 'মাইচেম্বার ডেস্ক' : 'MyChamber Desk'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-primary">
                  <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden={true} />
                  <span>DEMO</span>
                </span>
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {actor.name} ·{' '}
                {isDoctor
                  ? locale === 'bn'
                    ? 'চিকিৎসক'
                    : 'Doctor'
                  : locale === 'bn'
                    ? 'চেম্বার সহকারী'
                    : 'Assistant'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={
                locale === 'en' ? 'Switch to Bangla' : 'Switch to English'
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Globe className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
              <span>{locale === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'পাবলিক সাইট' : 'Public Site'}</span>
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
            </button>
          </div>
        </div>

        <div className="border-t border-border bg-muted/60">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
            <nav
              aria-label={
                locale === 'bn' ? 'প্যানেল নেভিগেশন' : 'Panel navigation'
              }
              className="flex flex-wrap items-center gap-2"
            >
              <Link
                href="/panel/today"
                aria-current={
                  pathname.startsWith('/panel/today') ? 'page' : undefined
                }
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  pathname.startsWith('/panel/today')
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-surface text-foreground border border-border hover:bg-muted'
                }`}
              >
                <ClipboardList className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{locale === 'bn' ? 'আজকের কিউ' : 'Today Queue'}</span>
              </Link>

              <Link
                href="/panel/print"
                aria-current={
                  pathname.startsWith('/panel/print') ? 'page' : undefined
                }
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  pathname.startsWith('/panel/print')
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-surface text-foreground border border-border hover:bg-muted'
                }`}
              >
                <Printer className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{locale === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
              </Link>

              <Link
                href="/panel/patients"
                aria-current={
                  pathname.startsWith('/panel/patients') ? 'page' : undefined
                }
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  pathname.startsWith('/panel/patients')
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-surface text-foreground border border-border hover:bg-muted'
                }`}
              >
                <Users className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{locale === 'bn' ? 'রোগী তালিকা' : 'Patients'}</span>
              </Link>

              <Link
                href="/panel/cash"
                aria-current={
                  pathname.startsWith('/panel/cash') ? 'page' : undefined
                }
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  pathname.startsWith('/panel/cash')
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-surface text-foreground border border-border hover:bg-muted'
                }`}
              >
                <Banknote className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{locale === 'bn' ? 'ক্যাশ' : 'Cash'}</span>
              </Link>

              {isDoctor ? (
                <>
                  <Link
                    href="/panel/doctor"
                    aria-current={
                      pathname.startsWith('/panel/doctor') ? 'page' : undefined
                    }
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      pathname.startsWith('/panel/doctor')
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-surface text-foreground border border-border hover:bg-muted'
                    }`}
                  >
                    <LayoutDashboard
                      className="h-4 w-4 shrink-0"
                      aria-hidden={true}
                    />
                    <span>
                      {locale === 'bn'
                        ? 'ডাক্তার ড্যাশবোর্ড'
                        : 'Doctor Dashboard'}
                    </span>
                  </Link>

                  <Link
                    href="/panel/schedule"
                    aria-current={
                      pathname.startsWith('/panel/schedule')
                        ? 'page'
                        : undefined
                    }
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      pathname.startsWith('/panel/schedule')
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-surface text-foreground border border-border hover:bg-muted'
                    }`}
                  >
                    <CalendarClock
                      className="h-4 w-4 shrink-0"
                      aria-hidden={true}
                    />
                    <span>
                      {locale === 'bn' ? 'সময়সূচি' : 'Schedule'}
                    </span>
                  </Link>

                  <Link
                    href="/panel/leave"
                    aria-current={
                      pathname.startsWith('/panel/leave') ? 'page' : undefined
                    }
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      pathname.startsWith('/panel/leave')
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-surface text-foreground border border-border hover:bg-muted'
                    }`}
                  >
                    <CalendarOff
                      className="h-4 w-4 shrink-0"
                      aria-hidden={true}
                    />
                    <span>{locale === 'bn' ? 'ছুটি' : 'Leave'}</span>
                  </Link>

                  <Link
                    href="/panel/content"
                    aria-current={
                      pathname.startsWith('/panel/content') ? 'page' : undefined
                    }
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      pathname.startsWith('/panel/content')
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-surface text-foreground border border-border hover:bg-muted'
                    }`}
                  >
                    <Palette
                      className="h-4 w-4 shrink-0"
                      aria-hidden={true}
                    />
                    <span>
                      {locale === 'bn' ? 'কনটেন্ট ও থিম' : 'Content & Theme'}
                    </span>
                  </Link>

                  <Link
                    href="/panel/settings"
                    aria-current={
                      pathname.startsWith('/panel/settings')
                        ? 'page'
                        : undefined
                    }
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      pathname.startsWith('/panel/settings')
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-surface text-foreground border border-border hover:bg-muted'
                    }`}
                  >
                    <Settings
                      className="h-4 w-4 shrink-0"
                      aria-hidden={true}
                    />
                    <span>{locale === 'bn' ? 'সেটিংস' : 'Settings'}</span>
                  </Link>
                </>
              ) : null}
            </nav>

            <div
              role="group"
              aria-label={
                locale === 'bn' ? 'চেম্বার নির্বাচন' : 'Scoped chambers'
              }
              className="flex flex-wrap items-center gap-2"
            >
              {allowedChambers.map((chamber) => {
                const isSelected = selectedChamberId === chamber.id;
                const buttonClasses = `inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isSelected
                    ? 'border-primary bg-surface text-primary shadow-xs'
                    : 'border-border bg-surface/80 text-muted-foreground hover:bg-surface hover:text-foreground'
                }`;

                if (onSelectChamber) {
                  return (
                    <button
                      key={chamber.id}
                      type="button"
                      onClick={() => onSelectChamber(chamber.id)}
                      aria-pressed={isSelected}
                      className={buttonClasses}
                    >
                      <Building2
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden={true}
                      />
                      <span>{chamber.name[locale]}</span>
                    </button>
                  );
                }

                const chamberTargetPath = pathname.startsWith('/panel/print')
                  ? '/panel/print'
                  : pathname.startsWith('/panel/cash')
                    ? '/panel/cash'
                    : '/panel/today';

                return (
                  <Link
                    key={chamber.id}
                    href={`${chamberTargetPath}?chamberId=${encodeURIComponent(chamber.id)}`}
                    className={buttonClasses}
                  >
                    <Building2
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden={true}
                    />
                    <span>{chamber.name[locale]}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  );
}

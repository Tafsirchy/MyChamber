'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Globe, Lock, Menu, Stethoscope, X } from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import type { PublicDoctor } from './types';

/**
 * Deep Primary public patient navigation header with EN/বাংলা toggle and Staff Panel link.
 */
export function SiteHeader({ doctor }: { doctor: PublicDoctor }) {
  const { locale, toggleLocale } = useI18n();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { href: '/', label: locale === 'bn' ? 'হোম' : 'Home' },
    { href: '/about', label: locale === 'bn' ? 'ডাক্তার পরিচিতি' : 'About' },
    { href: '/services', label: locale === 'bn' ? 'সেবাসমূহ' : 'Services' },
    { href: '/articles', label: locale === 'bn' ? 'স্বাস্থ্য বার্তা' : 'Articles' },
    { href: '/schedule', label: locale === 'bn' ? 'সময়সূচি' : 'Schedule' },
    { href: '/privacy', label: locale === 'bn' ? 'গোপনীয়তা' : 'Privacy' },
  ];

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-30 border-b border-primary/20 bg-primary text-primary-foreground">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <a
          href="/"
          className="inline-flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1 text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
            <Stethoscope className="h-5 w-5" aria-hidden={true} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-bold leading-tight sm:text-base">
              {doctor.name[locale]}
            </span>
            <span className="truncate text-xs text-white/80">
              {doctor.specialty[locale]}
            </span>
          </span>
        </a>

        <nav
          aria-label={locale === 'bn' ? 'প্রধান মেনু' : 'Main navigation'}
          className="hidden items-center gap-0.5 lg:flex"
        >
          {navLinks.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'text-white/90 hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleLocale}
            aria-label={
              locale === 'en' ? 'Switch to Bangla' : 'Switch to English'
            }
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Globe className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{locale === 'en' ? 'বাংলা' : 'EN'}</span>
          </button>

          <Link
            href="/panel/login"
            className="hidden min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/25 px-3 py-2 text-xs font-medium text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:inline-flex"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'স্টাফ প্যানেল' : 'Staff Panel'}</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-site-nav"
            aria-label={
              mobileOpen
                ? locale === 'bn'
                  ? 'মেনু বন্ধ করুন'
                  : 'Close menu'
                : locale === 'bn'
                  ? 'মেনু খুলুন'
                  : 'Open menu'
            }
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/25 bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden={true} />
            ) : (
              <Menu className="h-5 w-5" aria-hidden={true} />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="mobile-site-nav"
          aria-label={locale === 'bn' ? 'মোবাইল মেনু' : 'Mobile navigation'}
          className="border-t border-white/15 bg-primary px-4 py-3 lg:hidden"
        >
          <div className="flex flex-col gap-2">
            {navLinks.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'text-white/90 hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/panel/login"
              onClick={() => setMobileOpen(false)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/25 px-3 py-2 text-sm font-medium text-white/90 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Lock className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'স্টাফ প্যানেল' : 'Staff Panel'}</span>
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

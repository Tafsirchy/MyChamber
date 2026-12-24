import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Hind_Siliguri, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import {
  DEFAULT_LOCALE,
  DEFAULT_THEME_PRESET,
  LOCALE_COOKIE_NAME,
  THEME_COOKIE_NAME,
  isValidLocale,
  isValidThemePreset,
} from '@mychamber/shared/i18n/dictionary';
import { AppProviders } from '@/components/providers/app-providers';
import { getServerContext } from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const hindSiliguri = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-hind-siliguri',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MyChamber — Doctor Chamber & Live Queue Platform',
  description:
    'Bilingual doctor chamber website, online serial booking, and live clinical queue management.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  const rawTheme = cookieStore.get(THEME_COOKIE_NAME)?.value;

  const initialLocale = isValidLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  let initialTheme = isValidThemePreset(rawTheme)
    ? rawTheme
    : DEFAULT_THEME_PRESET;

  if (!isValidThemePreset(rawTheme)) {
    try {
      const siteData = await getServerContext().contentService.getPublicSiteData(
        DEMO_DOCTOR_ID,
      );
      if (isValidThemePreset(siteData.doctor.theme.preset)) {
        initialTheme = siteData.doctor.theme.preset;
      }
    } catch {
      initialTheme = DEFAULT_THEME_PRESET;
    }
  }

  return (
    <html
      lang={initialLocale}
      data-theme={initialTheme}
      className={`${plusJakartaSans.variable} ${hindSiliguri.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background text-foreground antialiased">
        <AppProviders initialLocale={initialLocale} initialTheme={initialTheme}>
          {children}
        </AppProviders>
      </body>
    </html>
  );
}

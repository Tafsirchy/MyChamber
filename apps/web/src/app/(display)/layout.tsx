import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import {
  THEME_COOKIE_NAME,
  isValidThemePreset,
} from '@mychamber/shared/i18n/dictionary';
import { SiteThemeSync } from '@/components/site/site-theme-sync';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Waiting-Room Queue Display — MyChamber',
  description:
    'Privacy-safe waiting-room TV queue display showing active serial numbers.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DisplayLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [siteData, cookieStore] = await Promise.all([
    loadDemoPublicSiteData(),
    cookies(),
  ]);
  const rawThemeCookie = cookieStore.get(THEME_COOKIE_NAME)?.value;
  const hasThemeOverride = isValidThemePreset(rawThemeCookie);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteThemeSync
        preset={siteData.doctor.theme.preset}
        hasThemeOverride={hasThemeOverride}
      />
      {children}
    </div>
  );
}

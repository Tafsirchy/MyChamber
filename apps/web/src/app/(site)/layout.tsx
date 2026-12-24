import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import {
  THEME_COOKIE_NAME,
  isValidThemePreset,
} from '@mychamber/shared/i18n/dictionary';
import { DemoBanner } from '@/components/site/demo-banner';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { SiteThemeSync } from '@/components/site/site-theme-sync';
import { StickyMobileBar } from '@/components/site/sticky-mobile-bar';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SiteLayout({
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
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteThemeSync
        preset={siteData.doctor.theme.preset}
        hasThemeOverride={hasThemeOverride}
      />
      <DemoBanner
        bmdcNo={siteData.doctor.bmdcNo}
        isDemo={siteData.doctor.isDemo}
      />
      <SiteHeader doctor={siteData.doctor} />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <SiteFooter doctor={siteData.doctor} />
      <StickyMobileBar phone={siteData.doctor.phone} />
    </div>
  );
}

import type { Metadata } from 'next';
import { AboutView } from '@/components/site/about-view';
import { getDhakaTodayDate } from '@/components/site/formatters';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'About Doctor (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AboutPage() {
  const siteData = await loadDemoPublicSiteData();
  return <AboutView data={siteData} todayDate={getDhakaTodayDate()} />;
}

import type { Metadata } from 'next';
import { getDhakaTodayDate } from '@/components/site/formatters';
import { HomeView } from '@/components/site/home-view';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Dr. Rafiqul Hasan (DEMO) — MyChamber',
  description:
    'Demonstration doctor chamber website with live serial tracking and transparent consultation schedules.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function HomePage() {
  const siteData = await loadDemoPublicSiteData();
  return <HomeView data={siteData} todayDate={getDhakaTodayDate()} />;
}

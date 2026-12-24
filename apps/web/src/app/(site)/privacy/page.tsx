import type { Metadata } from 'next';
import { PrivacyView } from '@/components/site/privacy-view';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy & PDPA 2026 Notice (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PrivacyPage() {
  const siteData = await loadDemoPublicSiteData();
  return <PrivacyView doctor={siteData.doctor} />;
}

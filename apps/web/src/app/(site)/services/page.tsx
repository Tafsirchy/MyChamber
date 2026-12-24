import type { Metadata } from 'next';
import { ServicesView } from '@/components/site/services-view';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Consultation Services & Fees (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ServicesPage() {
  const siteData = await loadDemoPublicSiteData();
  return <ServicesView data={siteData} />;
}

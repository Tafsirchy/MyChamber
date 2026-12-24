import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServiceDetailView } from '@/components/site/services-view';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Service Details (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const siteData = await loadDemoPublicSiteData();
  const service = siteData.contents.find(
    (c) => c.type === 'service' && c.slug === slug,
  );

  if (!service) {
    notFound();
  }

  return <ServiceDetailView data={siteData} service={service} />;
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArticleDetailView } from '@/components/site/articles-view';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Health Awareness Guide (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const siteData = await loadDemoPublicSiteData();
  const item = siteData.contents.find(
    (c) => (c.type === 'article' || c.type === 'video') && c.slug === slug,
  );

  if (!item) {
    notFound();
  }

  return <ArticleDetailView data={siteData} item={item} />;
}

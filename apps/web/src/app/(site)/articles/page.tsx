import type { Metadata } from 'next';
import { ArticlesView } from '@/components/site/articles-view';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Health Awareness Articles & Videos (DEMO) — MyChamber',
  description:
    'Evidence-based bilingual health awareness articles and educational patient video guides.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ArticlesPage() {
  const siteData = await loadDemoPublicSiteData();
  return <ArticlesView data={siteData} />;
}

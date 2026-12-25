import type { Metadata } from 'next';
import { getDhakaTodayDate } from '@/components/site/formatters';
import { ScheduleView } from '@/components/site/schedule-view';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Chamber Schedule & Fees (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ chamber?: string }>;
}) {
  const [siteData, resolvedParams] = await Promise.all([
    loadDemoPublicSiteData(),
    searchParams,
  ]);
  return (
    <ScheduleView
      data={siteData}
      initialChamberId={resolvedParams.chamber ?? 'all'}
      todayDate={getDhakaTodayDate()}
    />
  );
}

import type { Metadata } from 'next';
import { BookingWizard } from '@/components/booking/booking-wizard';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Book Chamber Serial (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ chamber?: string; session?: string }>;
}) {
  const [siteData, resolvedParams] = await Promise.all([
    loadDemoPublicSiteData(),
    searchParams,
  ]);

  return (
    <BookingWizard
      data={siteData}
      initialChamberId={resolvedParams.chamber}
      initialSessionId={resolvedParams.session}
    />
  );
}

import type { Metadata } from 'next';
import { WaitingRoomQueueView } from '@/components/site/waiting-room-queue-view';
import { getServerContext } from '@/server/context';
import { loadDemoPublicSiteData } from '@/server/public-site';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Waiting-Room Queue Display — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function WaitingRoomQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ chamberId?: string }>;
}) {
  const { chamberId } = await searchParams;
  const ctx = getServerContext();
  const siteData = await loadDemoPublicSiteData();

  const validChamberId =
    chamberId && siteData.chambers.some((c) => c.id === chamberId)
      ? chamberId
      : undefined;

  const queueData = await ctx.queueService.getWaitingRoomQueue(
    DEMO_DOCTOR_ID,
    validChamberId,
  );

  return (
    <WaitingRoomQueueView
      initialData={queueData}
      chambers={siteData.chambers}
      selectedChamberId={validChamberId ?? null}
    />
  );
}

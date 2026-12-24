import type { Metadata } from 'next';
import { DoorCheckinView } from '@/components/booking/door-checkin-view';
import { DomainError, getServerContext } from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';
import type { DoorChamberInfo } from '@/server/services/reminder-service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Door QR Walk-In Check-In (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DoorCheckinPage({
  params,
}: {
  params: Promise<{ chamberSlug: string }>;
}) {
  const { chamberSlug } = await params;
  const ctx = getServerContext();

  let info: DoorChamberInfo | null = null;
  let unavailableCode: 'DOOR_QR_NOT_SUPPORTED' | 'CHAMBER_NOT_FOUND' | undefined;
  let unavailableMessage: string | undefined;

  try {
    info = await ctx.doorQrService.getDoorChamberInfo(
      chamberSlug,
      DEMO_DOCTOR_ID,
    );
  } catch (err) {
    if (err instanceof DomainError) {
      if (err.code === 'DOOR_QR_NOT_SUPPORTED') {
        unavailableCode = 'DOOR_QR_NOT_SUPPORTED';
        unavailableMessage = err.message;
      } else {
        unavailableCode = 'CHAMBER_NOT_FOUND';
        unavailableMessage = err.message;
      }
    } else {
      throw err;
    }
  }

  return (
    <DoorCheckinView
      chamberSlug={chamberSlug}
      initialInfo={info}
      unavailableCode={unavailableCode}
      unavailableMessage={unavailableMessage}
    />
  );
}

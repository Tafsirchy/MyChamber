import type { Metadata } from 'next';
import Link from 'next/link';
import {
  LiveQueueTracker,
  type PublicQueueStatus,
} from '@/components/booking/live-queue-tracker';
import { getServerContext } from '@/server/context';
import { DomainError } from '@/server/services/booking-service';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Live Serial Tracker (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function BookingTrackerPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  let queueStatus: PublicQueueStatus | null = null;
  let notFoundMessage: string | null = null;

  try {
    queueStatus = (await getServerContext().queueService.getPublicQueueStatus(
      DEMO_DOCTOR_ID,
      token,
    )) as PublicQueueStatus;
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFoundMessage = error.message;
    } else {
      throw error;
    }
  }

  if (!queueStatus) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <div className="space-y-4 rounded-2xl border border-border bg-surface p-6 text-center shadow-xs sm:p-8">
          <h1 className="text-xl font-bold text-foreground sm:text-2xl">
            Serial Tracking Link Not Found
          </h1>
          <p className="text-sm text-muted-foreground">
            {notFoundMessage ??
              'We could not find an appointment for this tracking token.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Link
              href="/book"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Book a New Serial
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <LiveQueueTracker initialData={queueStatus} />;
}

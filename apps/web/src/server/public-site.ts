import type { PublicSiteData } from '@/components/site/types';
import { getServerContext } from '@/server/context';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';

/**
 * Ensures 30 days of upcoming sessions exist and loads bilingual public doctor site data.
 */
export async function loadDemoPublicSiteData(): Promise<PublicSiteData> {
  const ctx = getServerContext();
  await ctx.scheduleService.ensureUpcomingSessions(DEMO_DOCTOR_ID, 30);
  return ctx.contentService.getPublicSiteData(DEMO_DOCTOR_ID);
}

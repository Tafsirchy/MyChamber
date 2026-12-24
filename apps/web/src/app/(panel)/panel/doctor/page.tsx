import type { Metadata } from 'next';
import { DoctorAccessNotice } from '@/components/panel/doctor-access-notice';
import { DoctorDashboardView } from '@/components/panel/doctor-dashboard-view';
import { PanelShell } from '@/components/panel/panel-shell';
import { getServerContext } from '@/server/context';
import { requirePanelActor } from '@/server/panel-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Doctor Dashboard — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PanelDoctorPage() {
  const actor = await requirePanelActor();
  const ctx = getServerContext();
  const state = await ctx.store.read();

  const allowedChambers = state.chambers.filter(
    (c) =>
      c.doctorId === actor.doctorId &&
      c.active &&
      (actor.role !== 'assistant' || actor.chamberIds.includes(c.id)),
  );

  if (actor.role !== 'doctor' && actor.role !== 'super_admin') {
    return (
      <PanelShell actor={actor} chambers={allowedChambers}>
        <DoctorAccessNotice />
      </PanelShell>
    );
  }

  const [overview, todayWorkspace] = await Promise.all([
    ctx.contentService.getDoctorOverview(actor),
    ctx.queueService.getTodayWorkspace(actor),
  ]);

  return (
    <PanelShell
      actor={actor}
      chambers={allowedChambers}
      selectedChamberId={todayWorkspace.activeChamber?.id ?? null}
    >
      <DoctorDashboardView
        actor={actor}
        initialOverview={overview}
        initialWorkspace={todayWorkspace}
      />
    </PanelShell>
  );
}

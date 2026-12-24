import type { Metadata } from 'next';
import { DoctorAccessNotice } from '@/components/panel/doctor-access-notice';
import { LeaveCalendarView } from '@/components/panel/leave-calendar-view';
import { PanelShell } from '@/components/panel/panel-shell';
import { getServerContext } from '@/server/context';
import { requirePanelActor } from '@/server/panel-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Leave Calendar — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PanelLeavePage() {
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

  const overview = await ctx.scheduleService.getScheduleOverview(
    actor.doctorId,
  );

  return (
    <PanelShell actor={actor} chambers={allowedChambers}>
      <LeaveCalendarView
        actor={actor}
        initialData={{
          holidays: overview.holidays,
          chambers: overview.chambers,
        }}
      />
    </PanelShell>
  );
}

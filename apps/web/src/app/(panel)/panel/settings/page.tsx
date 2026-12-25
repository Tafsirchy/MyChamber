import type { Metadata } from 'next';
import { DoctorAccessNotice } from '@/components/panel/doctor-access-notice';
import { PanelShell } from '@/components/panel/panel-shell';
import { SettingsView } from '@/components/panel/settings-view';
import { getServerContext } from '@/server/context';
import { requirePanelActor } from '@/server/panel-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Chamber & Assistant Settings — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PanelSettingsPage() {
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

  const settings = await ctx.contentService.getSettings(actor);
  const emailNotifications = await ctx.emailAdapter.getEmailOutbox(
    actor.doctorId,
    15,
  );

  return (
    <PanelShell actor={actor} chambers={allowedChambers}>
      <SettingsView
        actor={actor}
        initialData={settings}
        initialEmailState={{
          mode: ctx.emailAdapter.mode,
          notifications: emailNotifications,
        }}
      />
    </PanelShell>
  );
}

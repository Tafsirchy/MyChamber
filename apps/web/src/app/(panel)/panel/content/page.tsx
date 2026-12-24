import type { Metadata } from 'next';
import { ContentThemeStudio } from '@/components/panel/content-theme-studio';
import { DoctorAccessNotice } from '@/components/panel/doctor-access-notice';
import { PanelShell } from '@/components/panel/panel-shell';
import { getServerContext } from '@/server/context';
import { requirePanelActor } from '@/server/panel-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Content & Theme Studio — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PanelContentPage() {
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

  const workspace = await ctx.contentService.getContentWorkspace(actor);

  return (
    <PanelShell actor={actor} chambers={allowedChambers}>
      <ContentThemeStudio actor={actor} initialData={workspace} />
    </PanelShell>
  );
}

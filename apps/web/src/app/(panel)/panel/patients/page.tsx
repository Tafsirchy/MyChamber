import type { Metadata } from 'next';
import { PanelShell } from '@/components/panel/panel-shell';
import { PatientsDirectory } from '@/components/panel/patients-directory';
import { getServerContext } from '@/server/context';
import { requirePanelActor } from '@/server/panel-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Patient Directory — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PanelPatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const actor = await requirePanelActor();
  const { q = '' } = await searchParams;
  const ctx = getServerContext();

  const state = await ctx.store.read();
  const doctor = state.doctors.find((d) => d.id === actor.doctorId);
  const canViewPrivateNotes =
    actor.role !== 'assistant' ||
    Boolean(doctor?.assistantPermissions.canViewPrivateNotes);
  const canViewReports =
    actor.role !== 'assistant' ||
    Boolean(doctor?.assistantPermissions.canViewReports);
  const canCapturePrescription =
    actor.role !== 'assistant' ||
    Boolean(doctor?.assistantPermissions.canCapturePrescription);

  const allowedChambers = state.chambers.filter(
    (c) =>
      c.doctorId === actor.doctorId &&
      c.active &&
      (actor.role !== 'assistant' || actor.chamberIds.includes(c.id)),
  );

  const patients = await ctx.patientFeeService.searchByPhoneOrNo(
    actor.doctorId,
    q,
    actor,
  );

  return (
    <PanelShell actor={actor} chambers={allowedChambers}>
      <PatientsDirectory
        actor={actor}
        initialPatients={patients}
        chambers={allowedChambers}
        canViewPrivateNotes={canViewPrivateNotes}
        canViewReports={canViewReports}
        canCapturePrescription={canCapturePrescription}
        initialQuery={q}
      />
    </PanelShell>
  );
}

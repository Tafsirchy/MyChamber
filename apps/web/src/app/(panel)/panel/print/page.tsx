import type { Metadata } from 'next';
import { PanelShell } from '@/components/panel/panel-shell';
import { PrintSheetView } from '@/components/panel/print-sheet-view';
import type { TodayWorkspaceData } from '@/components/panel/types';
import { DomainError, getServerContext } from '@/server/context';
import { requirePanelActor } from '@/server/panel-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Print Queue & Serial Slips — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PanelPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ chamberId?: string }>;
}) {
  const actor = await requirePanelActor();
  const { chamberId } = await searchParams;
  const ctx = getServerContext();

  let workspace: TodayWorkspaceData;
  try {
    workspace = await ctx.queueService.getTodayWorkspace(actor, chamberId);
  } catch (err) {
    if (
      err instanceof DomainError &&
      (err.code === 'FORBIDDEN_CHAMBER' || err.code === 'CHAMBER_NOT_FOUND')
    ) {
      workspace = await ctx.queueService.getTodayWorkspace(actor);
    } else {
      throw err;
    }
  }

  const selectedChamber =
    workspace.activeChamber ??
    (chamberId
      ? workspace.chambers.find((c) => c.id === chamberId)
      : undefined) ??
    workspace.chambers[0] ??
    null;

  return (
    <PanelShell
      actor={actor}
      chambers={workspace.chambers}
      selectedChamberId={selectedChamber?.id ?? null}
    >
      <PrintSheetView
        workspace={workspace}
        actor={actor}
        selectedChamberId={selectedChamber?.id ?? null}
      />
    </PanelShell>
  );
}

import { PanelShell } from '@/components/panel/panel-shell';
import { TodayQueueBoard } from '@/components/panel/today-queue-board';
import type { TodayWorkspaceData } from '@/components/panel/types';
import { DomainError, getServerContext } from '@/server/context';
import { requirePanelActor } from '@/server/panel-auth';

export const dynamic = 'force-dynamic';

export default async function PanelTodayPage({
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
      <TodayQueueBoard
        initialWorkspace={workspace}
        actor={actor}
        selectedChamberId={selectedChamber?.id ?? null}
      />
    </PanelShell>
  );
}

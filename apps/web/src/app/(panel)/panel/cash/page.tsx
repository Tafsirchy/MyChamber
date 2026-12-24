import type { Metadata } from 'next';
import { DATE_YYYYMMDD_REGEX } from '@mychamber/shared';
import {
  CashSummaryView,
  type CashSummaryData,
} from '@/components/panel/cash-summary-view';
import { PanelShell } from '@/components/panel/panel-shell';
import { getDhakaTodayDate } from '@/components/site/formatters';
import { DomainError, getServerContext } from '@/server/context';
import { requirePanelActor } from '@/server/panel-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Daily Cash Summary — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PanelCashPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; chamberId?: string }>;
}) {
  const actor = await requirePanelActor();
  const { date, chamberId } = await searchParams;
  const ctx = getServerContext();

  const state = await ctx.store.read();
  const doctor = state.doctors.find((d) => d.id === actor.doctorId);
  const canViewCash =
    actor.role !== 'assistant' ||
    Boolean(doctor?.assistantPermissions.canViewCash);

  const allowedChambers = state.chambers.filter(
    (c) =>
      c.doctorId === actor.doctorId &&
      c.active &&
      (actor.role !== 'assistant' || actor.chamberIds.includes(c.id)),
  );

  const validDate =
    date && DATE_YYYYMMDD_REGEX.test(date) ? date : getDhakaTodayDate();
  const validChamberId =
    chamberId && allowedChambers.some((c) => c.id === chamberId)
      ? chamberId
      : undefined;

  let summary: CashSummaryData | null = null;
  if (canViewCash) {
    try {
      summary = await ctx.patientFeeService.getDailyCashSummary(
        actor,
        validDate,
        validChamberId,
      );
    } catch (err) {
      if (
        err instanceof DomainError &&
        err.code === 'FORBIDDEN_CASH_ACCESS'
      ) {
        summary = null;
      } else {
        throw err;
      }
    }
  }

  return (
    <PanelShell
      actor={actor}
      chambers={allowedChambers}
      selectedChamberId={validChamberId ?? null}
    >
      <CashSummaryView
        key={`${validDate}:${validChamberId ?? 'all'}`}
        actor={actor}
        canViewCash={canViewCash}
        initialSummary={summary}
        chambers={allowedChambers}
        initialDate={validDate}
        initialChamberId={validChamberId ?? ''}
      />
    </PanelShell>
  );
}

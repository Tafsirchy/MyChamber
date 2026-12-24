import type { Chamber, VisitType } from '../schemas/domain';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type FeeSuggestionReason =
  | 'free_report_window'
  | 'follow_up_window'
  | 'new_or_expired';

export interface FeeSuggestion {
  visitType: VisitType;
  suggestedFee: number;
  reason: FeeSuggestionReason;
}

/**
 * Suggests the consultation visit type and fee based on the chamber's fee windows and last visit date.
 */
export function suggestVisitFee(
  chamber: Pick<Chamber, 'fees' | 'followUpDays' | 'reportFreeDays'>,
  lastVisitAt: Date | string | null,
  requestedType: VisitType,
  now: Date = new Date(),
): FeeSuggestion {
  if (lastVisitAt === null || requestedType === 'new') {
    return {
      visitType: 'new',
      suggestedFee: chamber.fees.new,
      reason: 'new_or_expired',
    };
  }

  const lastVisitDate =
    lastVisitAt instanceof Date ? lastVisitAt : new Date(lastVisitAt);
  if (Number.isNaN(lastVisitDate.getTime())) {
    return {
      visitType: 'new',
      suggestedFee: chamber.fees.new,
      reason: 'new_or_expired',
    };
  }

  const daysSinceLastVisit = Math.max(
    0,
    (now.getTime() - lastVisitDate.getTime()) / MS_PER_DAY,
  );

  if (
    requestedType === 'report' &&
    daysSinceLastVisit <= chamber.reportFreeDays
  ) {
    return {
      visitType: 'report',
      suggestedFee: chamber.fees.report,
      reason: 'free_report_window',
    };
  }

  if (daysSinceLastVisit <= chamber.followUpDays) {
    return {
      visitType: 'follow_up',
      suggestedFee: chamber.fees.followUp,
      reason: 'follow_up_window',
    };
  }

  return {
    visitType: 'new',
    suggestedFee: chamber.fees.new,
    reason: 'new_or_expired',
  };
}

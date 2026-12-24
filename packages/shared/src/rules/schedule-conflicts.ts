import type { ScheduleRule } from '../schemas/domain';

export interface ScheduleConflict {
  existingRuleId: string;
  type: 'overlap' | 'short_travel_gap';
  message: string;
}

export interface ScheduleConflictResult {
  hasConflict: boolean;
  conflicts: ScheduleConflict[];
}

export type ScheduleRuleCandidate = Omit<ScheduleRule, 'id'> & { id?: string };

function parseTimeToMinutes(hhmm: string): number {
  const [hhStr, mmStr] = hhmm.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  return hh * 60 + mm;
}

function weeksCanCollide(
  a: ScheduleRule['weekOfMonth'],
  b: ScheduleRule['weekOfMonth'],
): boolean {
  return a === 'all' || b === 'all' || a === b;
}

function parityCanCollide(
  a?: ScheduleRule['biweeklyParity'],
  b?: ScheduleRule['biweeklyParity'],
): boolean {
  const normA = a ?? 'every';
  const normB = b ?? 'every';
  return normA === 'every' || normB === 'every' || normA === normB;
}

/**
 * Detects time overlaps and short inter-chamber travel gaps for a candidate weekly schedule rule.
 */
export function detectScheduleConflicts(
  existingRules: ScheduleRule[],
  candidate: ScheduleRuleCandidate,
  minTravelMinutes = 30,
): ScheduleConflictResult {
  const conflicts: ScheduleConflict[] = [];
  const candidateStart = parseTimeToMinutes(candidate.startTime);
  const candidateEnd = parseTimeToMinutes(candidate.endTime);

  for (const rule of existingRules) {
    if (rule.active === false) continue;
    if (candidate.id && rule.id === candidate.id) continue;
    if (rule.doctorId !== candidate.doctorId) continue;
    if (rule.weekday !== candidate.weekday) continue;
    if (!weeksCanCollide(rule.weekOfMonth, candidate.weekOfMonth)) continue;
    if (!parityCanCollide(rule.biweeklyParity, candidate.biweeklyParity)) continue;

    const existingStart = parseTimeToMinutes(rule.startTime);
    const existingEnd = parseTimeToMinutes(rule.endTime);

    const overlaps =
      candidateStart < existingEnd && existingStart < candidateEnd;
    if (overlaps) {
      conflicts.push({
        existingRuleId: rule.id,
        type: 'overlap',
        message: `Overlaps with ${rule.startTime}-${rule.endTime} at chamber ${rule.chamberId}.`,
      });
      continue;
    }

    if (rule.chamberId !== candidate.chamberId) {
      const gapMinutes =
        candidateEnd <= existingStart
          ? existingStart - candidateEnd
          : candidateStart - existingEnd;

      if (gapMinutes < minTravelMinutes) {
        conflicts.push({
          existingRuleId: rule.id,
          type: 'short_travel_gap',
          message: `Only ${gapMinutes} min travel gap with ${rule.startTime}-${rule.endTime} at chamber ${rule.chamberId} (minimum ${minTravelMinutes} min).`,
        });
      }
    }
  }

  return {
    hasConflict: conflicts.length > 0,
    conflicts,
  };
}

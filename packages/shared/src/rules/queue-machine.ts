import type { AppointmentStatus } from '../schemas/domain';

export const ALLOWED_STATUS_TRANSITIONS: Record<
  AppointmentStatus,
  readonly AppointmentStatus[]
> = {
  booked: ['arrived', 'in_consultation', 'skipped', 'cancelled', 'no_show'],
  arrived: ['in_consultation', 'skipped', 'cancelled', 'no_show'],
  in_consultation: ['done', 'skipped', 'cancelled'],
  skipped: ['arrived', 'in_consultation', 'cancelled', 'no_show'],
  done: [],
  cancelled: [],
  no_show: [],
} as const;

/**
 * Checks whether an appointment status transition is permitted by the chamber queue state machine.
 */
export function canTransitionStatus(
  from: AppointmentStatus,
  to: AppointmentStatus,
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

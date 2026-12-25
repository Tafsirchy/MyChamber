import { randomUUID } from 'node:crypto';
import {
  AuditLogSchema,
  DATE_YYYYMMDD_REGEX,
  HolidaySchema,
  LocalizedTextSchema,
  ScheduleExceptionSchema,
  ScheduleRuleSchema,
  SessionSchema,
  TIME_HHMM_REGEX,
  WeekOfMonthSchema,
  detectScheduleConflicts,
  getDhakaTodayDate,
  type AppointmentStatus,
  type Notification,
  type ScheduleException,
  type ScheduleRule,
  type Session,
} from '@mychamber/shared';
import { z } from 'zod';
import type {
  Actor,
  DataStore,
  DatabaseState,
  EmailAdapter,
  RealtimeBus,
  SendEmailInput,
  SmsAdapter,
} from '../adapters/types';
import { DomainError } from './booking-service';

const ACTIVE_BOOKING_STATUSES: readonly AppointmentStatus[] = [
  'booked',
  'arrived',
  'in_consultation',
  'skipped',
];

export const SaveWeeklyRuleInputSchema = z
  .object({
    id: z.string().min(1).optional(),
    chamberId: z.string().min(1),
    weekday: z.number().int().min(0).max(6),
    weekOfMonth: WeekOfMonthSchema.default('all'),
    biweeklyParity: z.enum(['every', 'odd', 'even']).default('every'),
    startTime: z.string().regex(TIME_HHMM_REGEX),
    endTime: z.string().regex(TIME_HHMM_REGEX),
    onlineCapacity: z.number().int().nonnegative(),
    walkInCapacity: z.number().int().nonnegative(),
    active: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.startTime >= data.endTime) {
      ctx.addIssue({
        code: 'custom',
        path: ['endTime'],
        message: 'End time must be after start time.',
      });
    }
  });
export type SaveWeeklyRuleInput = z.input<typeof SaveWeeklyRuleInputSchema>;

export const SaveScheduleExceptionInputSchema = z
  .object({
    id: z.string().min(1).optional(),
    kind: z.literal('exception').optional(),
    chamberId: z.string().min(1),
    date: z.string().regex(DATE_YYYYMMDD_REGEX),
    type: z.enum(['cancelled', 'modified', 'added']),
    startTime: z.string().regex(TIME_HHMM_REGEX).optional(),
    endTime: z.string().regex(TIME_HHMM_REGEX).optional(),
    onlineCapacity: z.number().int().nonnegative().optional(),
    walkInCapacity: z.number().int().nonnegative().optional(),
    reason: z.string().trim().max(300).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'added') {
      if (!data.startTime) {
        ctx.addIssue({
          code: 'custom',
          path: ['startTime'],
          message: 'Start time is required for an added one-off session.',
        });
      }
      if (!data.endTime) {
        ctx.addIssue({
          code: 'custom',
          path: ['endTime'],
          message: 'End time is required for an added one-off session.',
        });
      }
    }
    if ((data.startTime && !data.endTime) || (!data.startTime && data.endTime)) {
      ctx.addIssue({
        code: 'custom',
        path: [data.startTime ? 'endTime' : 'startTime'],
        message: 'Both start time and end time must be provided together.',
      });
    }
    if (data.startTime && data.endTime && data.startTime >= data.endTime) {
      ctx.addIssue({
        code: 'custom',
        path: ['endTime'],
        message: 'End time must be after start time.',
      });
    }
  });
export type SaveScheduleExceptionInput = z.input<
  typeof SaveScheduleExceptionInputSchema
>;

export const AddHolidayInputSchema = z
  .object({
    chamberId: z.string().min(1).nullable().optional().default(null),
    from: z.string().regex(DATE_YYYYMMDD_REGEX),
    to: z.string().regex(DATE_YYYYMMDD_REGEX),
    message: LocalizedTextSchema,
    action: z
      .enum(['preview', 'cancel_and_notify', 'migrate_and_notify'])
      .default('preview'),
  })
  .superRefine((data, ctx) => {
    if (data.from > data.to) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'End date must be on or after start date.',
      });
    }
  });
export type AddHolidayInput = z.input<typeof AddHolidayInputSchema>;

function assertDoctorActor(actor: Actor | null): asserts actor is Actor {
  if (!actor) {
    throw new DomainError('UNAUTHORIZED', 'Authentication is required.', 401);
  }
  if (actor.role !== 'doctor' && actor.role !== 'super_admin') {
    throw new DomainError(
      'FORBIDDEN',
      'Doctor permissions are required for schedule and leave changes.',
      403,
    );
  }
}

function parseTimeToMinutes(hhmm: string): number {
  const [hh, mm] = hhmm.split(':').map(Number);
  return (hh ?? 0) * 60 + (mm ?? 0);
}

function addUtcDays(baseDateStr: string, offsetDays: number): Date {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + offsetDays));
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function matchesRuleOnDate(rule: ScheduleRule, date: Date): boolean {
  if (rule.active === false) {
    return false;
  }
  if (date.getUTCDay() !== rule.weekday) {
    return false;
  }
  if (rule.weekOfMonth !== 'all') {
    const occurrence = Math.floor((date.getUTCDate() - 1) / 7) + 1;
    if (occurrence !== rule.weekOfMonth) {
      return false;
    }
  }
  if (rule.biweeklyParity !== 'every') {
    const weekNumber = Math.floor(
      date.getTime() / (7 * 24 * 60 * 60 * 1000),
    );
    const parity = weekNumber % 2 === 0 ? 'even' : 'odd';
    if (parity !== rule.biweeklyParity) {
      return false;
    }
  }
  return true;
}

function isDateOnHoliday(
  state: DatabaseState,
  doctorId: string,
  chamberId: string,
  dateStr: string,
): boolean {
  return state.holidays.some(
    (h) =>
      h.doctorId === doctorId &&
      dateStr >= h.from &&
      dateStr <= h.to &&
      (h.chamberId === null || h.chamberId === chamberId),
  );
}

function buildMissingSessions(
  state: DatabaseState,
  doctorId: string,
  days: number,
  todayStr: string,
): Session[] {
  const activeChamberMap = new Map(
    state.chambers
      .filter((c) => c.doctorId === doctorId && c.active)
      .map((c) => [c.id, c]),
  );
  const rules = state.scheduleRules.filter(
    (r) => r.doctorId === doctorId && r.active,
  );
  const existingKeys = new Set(
    state.sessions
      .filter((s) => s.doctorId === doctorId)
      .map((s) => `${s.chamberId}|${s.date}|${s.startTime}`),
  );

  const created: Session[] = [];

  for (let offset = 0; offset < days; offset += 1) {
    const date = addUtcDays(todayStr, offset);
    const dateStr = formatUtcDate(date);

    for (const rule of rules) {
      const chamber = activeChamberMap.get(rule.chamberId);
      if (!chamber) continue;
      if (!matchesRuleOnDate(rule, date)) continue;
      if (isDateOnHoliday(state, doctorId, rule.chamberId, dateStr)) continue;

      const exception = state.scheduleExceptions.find(
        (ex) =>
          ex.doctorId === doctorId &&
          ex.chamberId === rule.chamberId &&
          ex.date === dateStr &&
          ex.type !== 'added',
      );
      if (exception?.type === 'cancelled') continue;

      const startTime =
        exception?.type === 'modified' && exception.startTime
          ? exception.startTime
          : rule.startTime;
      const endTime =
        exception?.type === 'modified' && exception.endTime
          ? exception.endTime
          : rule.endTime;
      const onlineCapacity =
        chamber.bookingMode === 'info_only'
          ? 0
          : (exception?.type === 'modified' &&
            exception.onlineCapacity !== undefined
              ? exception.onlineCapacity
              : rule.onlineCapacity);
      const walkInCapacity =
        chamber.bookingMode === 'full'
          ? (exception?.type === 'modified' &&
            exception.walkInCapacity !== undefined
              ? exception.walkInCapacity
              : rule.walkInCapacity)
          : 0;

      const key = `${rule.chamberId}|${dateStr}|${startTime}`;
      if (existingKeys.has(key)) continue;

      existingKeys.add(key);
      created.push(
        SessionSchema.parse({
          id: `sess-${rule.chamberId}-${dateStr}-${startTime.replace(':', '')}`,
          doctorId,
          chamberId: rule.chamberId,
          date: dateStr,
          startTime,
          endTime,
          onlineCapacity,
          walkInCapacity,
          capacity: onlineCapacity + walkInCapacity,
          onlineBooked: 0,
          walkInBooked: 0,
          booked: 0,
          lastSerial: 0,
          currentSerial: 0,
          delayMinutes: 0,
          status: 'open',
        }),
      );
    }

    // Handle ad-hoc added exceptions on this date
    const addedExceptions = state.scheduleExceptions.filter(
      (ex) =>
        ex.doctorId === doctorId &&
        ex.date === dateStr &&
        ex.type === 'added' &&
        ex.startTime &&
        ex.endTime,
    );
    for (const ex of addedExceptions) {
      const chamber = activeChamberMap.get(ex.chamberId);
      if (!chamber || !ex.startTime || !ex.endTime) continue;
      if (isDateOnHoliday(state, doctorId, ex.chamberId, dateStr)) continue;

      const key = `${ex.chamberId}|${dateStr}|${ex.startTime}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const onlineCapacity =
        chamber.bookingMode === 'info_only' ? 0 : (ex.onlineCapacity ?? 0);
      const walkInCapacity =
        chamber.bookingMode === 'full' ? (ex.walkInCapacity ?? 0) : 0;

      created.push(
        SessionSchema.parse({
          id: `sess-${ex.chamberId}-${dateStr}-${ex.startTime.replace(':', '')}`,
          doctorId,
          chamberId: ex.chamberId,
          date: dateStr,
          startTime: ex.startTime,
          endTime: ex.endTime,
          onlineCapacity,
          walkInCapacity,
          capacity: onlineCapacity + walkInCapacity,
          onlineBooked: 0,
          walkInBooked: 0,
          booked: 0,
          lastSerial: 0,
          currentSerial: 0,
          delayMinutes: 0,
          status: 'open',
        }),
      );
    }
  }

  return created;
}

/**
 * Manages multi-chamber weekly schedule rules, conflict/travel-gap validation,
 * holiday/leave cancellation workflows, and lazy idempotent 30-day session generation.
 */
export class ScheduleService {
  constructor(
    private readonly store: DataStore,
    private readonly smsAdapter: SmsAdapter,
    private readonly realtimeBus: RealtimeBus,
    private readonly emailAdapter?: EmailAdapter,
  ) {}

  private async dispatchEmails(emails: SendEmailInput[]): Promise<void> {
    if (!this.emailAdapter || emails.length === 0) return;
    await Promise.allSettled(
      emails.map((mail) => this.emailAdapter!.sendEmail(mail)),
    );
  }

  async ensureUpcomingSessions(
    doctorId: string,
    days = 30,
  ): Promise<Session[]> {
    const safeDays = Math.max(1, Math.min(90, Math.floor(days)));
    const todayStr = getDhakaTodayDate();
    const endDateStr = formatUtcDate(addUtcDays(todayStr, safeDays - 1));

    const initialState = await this.store.read();
    const doctor = initialState.doctors.find(
      (d) => d.id === doctorId && d.status === 'active',
    );
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const previewMissing = buildMissingSessions(
      initialState,
      doctorId,
      safeDays,
      todayStr,
    );

    if (previewMissing.length > 0) {
      await this.store.withTransaction((state) => {
        const toInsert = buildMissingSessions(
          state,
          doctorId,
          safeDays,
          todayStr,
        );
        if (toInsert.length > 0) {
          state.sessions.push(...toInsert);
        }
      });
    }

    const finalState =
      previewMissing.length > 0 ? await this.store.read() : initialState;

    return finalState.sessions
      .filter(
        (s) =>
          s.doctorId === doctorId &&
          s.date >= todayStr &&
          s.date <= endDateStr,
      )
      .sort((a, b) =>
        a.date !== b.date
          ? a.date.localeCompare(b.date)
          : a.startTime.localeCompare(b.startTime),
      );
  }

  async getScheduleOverview(doctorId: string) {
    const sessions = await this.ensureUpcomingSessions(doctorId, 30);
    const state = await this.store.read();

    const rules = state.scheduleRules.filter((r) => r.doctorId === doctorId);
    const exceptions = state.scheduleExceptions.filter(
      (e) => e.doctorId === doctorId,
    );

    return {
      chambers: state.chambers.filter(
        (c) => c.doctorId === doctorId && c.active,
      ),
      rules,
      exceptions,
      scheduleRules: rules,
      scheduleExceptions: exceptions,
      holidays: state.holidays
        .filter((h) => h.doctorId === doctorId)
        .sort((a, b) => b.from.localeCompare(a.from)),
      sessions,
    };
  }

  async saveWeeklyRule(actor: Actor | null, rawInput: SaveWeeklyRuleInput) {
    assertDoctorActor(actor);

    const parsed = SaveWeeklyRuleInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid schedule rule.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;

    const savedRule = await this.store.withTransaction((state) => {
      const chamber = state.chambers.find(
        (c) =>
          c.id === input.chamberId &&
          c.doctorId === actor.doctorId &&
          c.active,
      );
      if (!chamber) {
        throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
      }

      const normalizedOnline =
        chamber.bookingMode === 'info_only' ? 0 : input.onlineCapacity;
      const normalizedWalkIn =
        chamber.bookingMode === 'full' ? input.walkInCapacity : 0;

      const candidate = {
        id: input.id,
        doctorId: actor.doctorId,
        chamberId: input.chamberId,
        weekday: input.weekday,
        weekOfMonth: input.weekOfMonth,
        biweeklyParity: input.biweeklyParity,
        startTime: input.startTime,
        endTime: input.endTime,
        onlineCapacity: normalizedOnline,
        walkInCapacity: normalizedWalkIn,
        active: input.active,
      };

      if (candidate.active) {
        const doctorRules = state.scheduleRules.filter(
          (r) => r.doctorId === actor.doctorId,
        );
        const conflictCheck = detectScheduleConflicts(
          doctorRules,
          candidate,
          30,
        );
        if (conflictCheck.hasConflict) {
          throw new DomainError(
            'SCHEDULE_CONFLICT',
            conflictCheck.conflicts.map((c) => c.message).join(' '),
            409,
            { conflicts: conflictCheck.conflicts },
          );
        }
      }

      const nowIso = new Date().toISOString();
      let rule: ScheduleRule;

      if (input.id) {
        const idx = state.scheduleRules.findIndex(
          (r) => r.id === input.id && r.doctorId === actor.doctorId,
        );
        if (idx === -1) {
          throw new DomainError(
            'SCHEDULE_RULE_NOT_FOUND',
            'Schedule rule not found.',
            404,
          );
        }
        rule = ScheduleRuleSchema.parse({ ...candidate, id: input.id });
        state.scheduleRules[idx] = rule;
      } else {
        rule = ScheduleRuleSchema.parse({
          ...candidate,
          id: `rule-${randomUUID()}`,
        });
        state.scheduleRules.push(rule);
      }

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'schedule_rule_saved',
          targetType: 'schedule_rule',
          targetId: rule.id,
          metadata: {
            chamberId: rule.chamberId,
            weekday: rule.weekday,
            startTime: rule.startTime,
            endTime: rule.endTime,
          },
          at: nowIso,
        }),
      );

      return rule;
    });

    const sessions = await this.ensureUpcomingSessions(actor.doctorId, 30);

    return {
      rule: savedRule,
      sessions,
    };
  }

  async saveException(
    actor: Actor | null,
    rawInput: SaveScheduleExceptionInput,
  ) {
    assertDoctorActor(actor);

    const parsed = SaveScheduleExceptionInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid schedule exception.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;

    const txResult = await this.store.withTransaction((state) => {
      const chamber = state.chambers.find(
        (c) =>
          c.id === input.chamberId &&
          c.doctorId === actor.doctorId &&
          c.active,
      );
      if (!chamber) {
        throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
      }

      if (
        (input.type === 'added' || input.type === 'modified') &&
        input.startTime &&
        input.endTime
      ) {
        const candidateStart = parseTimeToMinutes(input.startTime);
        const candidateEnd = parseTimeToMinutes(input.endTime);

        const activeChamberIds = new Set(
          state.chambers
            .filter((c) => c.doctorId === actor.doctorId && c.active)
            .map((c) => c.id),
        );

        const occupiedSlotMap = new Map<
          string,
          { chamberId: string; startTime: string; endTime: string }
        >();

        // 1. Existing materialized active sessions on input.date
        for (const s of state.sessions) {
          if (
            s.doctorId !== actor.doctorId ||
            s.date !== input.date ||
            s.status === 'cancelled' ||
            s.status === 'ended'
          ) {
            continue;
          }
          if (input.type === 'modified' && s.chamberId === input.chamberId) {
            continue;
          }
          occupiedSlotMap.set(`${s.chamberId}|${s.startTime}|${s.endTime}`, {
            chamberId: s.chamberId,
            startTime: s.startTime,
            endTime: s.endTime,
          });
        }

        // 2. Unmaterialized active weekly rules matching input.date
        const targetDateUtc = addUtcDays(input.date, 0);
        for (const rule of state.scheduleRules) {
          if (
            rule.doctorId !== actor.doctorId ||
            !rule.active ||
            !activeChamberIds.has(rule.chamberId)
          ) {
            continue;
          }
          if (input.type === 'modified' && rule.chamberId === input.chamberId) {
            continue;
          }
          if (!matchesRuleOnDate(rule, targetDateUtc)) {
            continue;
          }
          if (isDateOnHoliday(state, actor.doctorId, rule.chamberId, input.date)) {
            continue;
          }

          const existingEx = state.scheduleExceptions.find(
            (ex) =>
              ex.doctorId === actor.doctorId &&
              ex.chamberId === rule.chamberId &&
              ex.date === input.date &&
              ex.type !== 'added',
          );
          if (existingEx?.type === 'cancelled') {
            continue;
          }

          const effStart =
            existingEx?.type === 'modified' && existingEx.startTime
              ? existingEx.startTime
              : rule.startTime;
          const effEnd =
            existingEx?.type === 'modified' && existingEx.endTime
              ? existingEx.endTime
              : rule.endTime;

          occupiedSlotMap.set(`${rule.chamberId}|${effStart}|${effEnd}`, {
            chamberId: rule.chamberId,
            startTime: effStart,
            endTime: effEnd,
          });
        }

        // 3. Unmaterialized added exceptions on input.date
        for (const ex of state.scheduleExceptions) {
          if (
            ex.doctorId !== actor.doctorId ||
            ex.date !== input.date ||
            ex.type !== 'added' ||
            !ex.startTime ||
            !ex.endTime ||
            (input.id && ex.id === input.id) ||
            !activeChamberIds.has(ex.chamberId)
          ) {
            continue;
          }
          if (isDateOnHoliday(state, actor.doctorId, ex.chamberId, input.date)) {
            continue;
          }
          occupiedSlotMap.set(`${ex.chamberId}|${ex.startTime}|${ex.endTime}`, {
            chamberId: ex.chamberId,
            startTime: ex.startTime,
            endTime: ex.endTime,
          });
        }

        for (const existing of occupiedSlotMap.values()) {
          const existingStart = parseTimeToMinutes(existing.startTime);
          const existingEnd = parseTimeToMinutes(existing.endTime);
          const overlaps =
            candidateStart < existingEnd && existingStart < candidateEnd;
          if (overlaps) {
            throw new DomainError(
              'SCHEDULE_CONFLICT',
              `Overlaps with ${existing.startTime}-${existing.endTime} at chamber ${existing.chamberId} on ${input.date}.`,
              409,
            );
          }
          if (existing.chamberId !== input.chamberId) {
            const gapMinutes =
              candidateEnd <= existingStart
                ? existingStart - candidateEnd
                : candidateStart - existingEnd;
            if (gapMinutes < 30) {
              throw new DomainError(
                'SCHEDULE_CONFLICT',
                `Only ${gapMinutes} min travel gap with ${existing.startTime}-${existing.endTime} at chamber ${existing.chamberId} on ${input.date} (minimum 30 min).`,
                409,
              );
            }
          }
        }
      }

      const normalizedOnline =
        input.onlineCapacity === undefined
          ? undefined
          : chamber.bookingMode === 'info_only'
            ? 0
            : input.onlineCapacity;
      const normalizedWalkIn =
        input.walkInCapacity === undefined
          ? undefined
          : chamber.bookingMode === 'full'
            ? input.walkInCapacity
            : 0;

      const candidateException = ScheduleExceptionSchema.parse({
        id: input.id ?? `exc-${randomUUID()}`,
        doctorId: actor.doctorId,
        chamberId: input.chamberId,
        date: input.date,
        type: input.type,
        ...(input.startTime ? { startTime: input.startTime } : {}),
        ...(input.endTime ? { endTime: input.endTime } : {}),
        ...(normalizedOnline !== undefined
          ? { onlineCapacity: normalizedOnline }
          : {}),
        ...(normalizedWalkIn !== undefined
          ? { walkInCapacity: normalizedWalkIn }
          : {}),
        ...(input.reason ? { reason: input.reason } : {}),
      });

      let savedException: ScheduleException = candidateException;
      if (input.id) {
        const idx = state.scheduleExceptions.findIndex(
          (e) => e.id === input.id && e.doctorId === actor.doctorId,
        );
        if (idx === -1) {
          throw new DomainError(
            'SCHEDULE_EXCEPTION_NOT_FOUND',
            'Schedule exception not found.',
            404,
          );
        }
        state.scheduleExceptions[idx] = savedException;
      } else if (input.type !== 'added') {
        const existingIdx = state.scheduleExceptions.findIndex(
          (e) =>
            e.doctorId === actor.doctorId &&
            e.chamberId === input.chamberId &&
            e.date === input.date &&
            e.type !== 'added',
        );
        if (existingIdx !== -1) {
          savedException = {
            ...candidateException,
            id: state.scheduleExceptions[existingIdx]!.id,
          };
          state.scheduleExceptions[existingIdx] = savedException;
        } else {
          state.scheduleExceptions.push(savedException);
        }
      } else {
        state.scheduleExceptions.push(savedException);
      }

      const nowIso = new Date().toISOString();
      const cancelledSessions: Array<{ id: string; chamberId: string }> = [];
      const updatedSessions: Array<{ id: string; chamberId: string }> = [];
      const notifications: Notification[] = [];
      const pendingEmails: SendEmailInput[] = [];
      const doctor = state.doctors.find((d) => d.id === actor.doctorId);
      let affectedCount = 0;

      const matchingSessions = state.sessions.filter(
        (s) =>
          s.doctorId === actor.doctorId &&
          s.chamberId === input.chamberId &&
          s.date === input.date &&
          s.status !== 'ended' &&
          s.status !== 'cancelled',
      );

      if (input.type === 'cancelled') {
        const matchingSessionIds = new Set(matchingSessions.map((s) => s.id));
        for (const sess of matchingSessions) {
          sess.status = 'cancelled';
          cancelledSessions.push({ id: sess.id, chamberId: sess.chamberId });
        }

        const affectedAppointments = state.appointments.filter(
          (a) =>
            a.doctorId === actor.doctorId &&
            matchingSessionIds.has(a.sessionId) &&
            ACTIVE_BOOKING_STATUSES.includes(a.status),
        );
        affectedCount = affectedAppointments.length;

        const reasonSuffix = input.reason ? `: ${input.reason}` : '';
        for (const apt of affectedAppointments) {
          apt.status = 'cancelled';
          apt.updatedAt = nowIso;
          const msg = `Chamber at ${chamber.name.en} is closed on ${input.date}${reasonSuffix}. Serial #${apt.serial} has been cancelled.`;
          notifications.push(
            this.smsAdapter.queueSmsInState(state, {
              doctorId: actor.doctorId,
              appointmentId: apt.id,
              recipientPhone: apt.patientSnapshot.phone,
              template: 'holiday_cancelled',
              message: msg,
            }),
          );
          if (apt.patientSnapshot.email) {
            pendingEmails.push({
              doctorId: actor.doctorId,
              appointmentId: apt.id,
              recipientEmail: apt.patientSnapshot.email,
              subject: `Session Cancelled (${input.date}) — ${chamber.name.en}`,
              template: 'holiday_cancelled',
              message: `Dear ${apt.patientSnapshot.name},\n\n${msg}`,
              doctorName: doctor?.name.en,
              actionUrl: '/schedule',
              actionLabel: 'View Upcoming Schedule',
              isDemo: doctor?.isDemo,
            });
          }
        }
        if (doctor?.email && affectedCount > 0) {
          pendingEmails.push({
            doctorId: actor.doctorId,
            recipientEmail: doctor.email,
            subject: `Schedule Exception Cancelled ${affectedCount} Booking(s) — ${chamber.name.en}`,
            template: 'holiday_cancelled_summary',
            message: `Chamber at ${chamber.name.en} was marked closed on ${input.date}${reasonSuffix}. ${affectedCount} booking(s) were cancelled and notified.`,
            doctorName: doctor.name.en,
            actionUrl: '/panel/doctor',
            actionLabel: 'Open Doctor Dashboard',
            isDemo: doctor.isDemo,
          });
        }
      } else if (input.type === 'modified') {
        for (const sess of matchingSessions) {
          if (input.startTime) sess.startTime = input.startTime;
          if (input.endTime) sess.endTime = input.endTime;
          if (normalizedOnline !== undefined) {
            sess.onlineCapacity = Math.max(sess.onlineBooked, normalizedOnline);
          }
          if (normalizedWalkIn !== undefined) {
            sess.walkInCapacity = Math.max(sess.walkInBooked, normalizedWalkIn);
          }
          sess.capacity = Math.max(
            sess.booked,
            sess.onlineCapacity + sess.walkInCapacity,
          );
          updatedSessions.push({ id: sess.id, chamberId: sess.chamberId });
        }
      }

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'schedule_exception_saved',
          targetType: 'schedule_exception',
          targetId: savedException.id,
          metadata: {
            chamberId: savedException.chamberId,
            date: savedException.date,
            type: savedException.type,
            ...(input.type === 'cancelled'
              ? {
                  cancelledSessionCount: cancelledSessions.length,
                  affectedBookings: affectedCount,
                }
              : {}),
          },
          at: nowIso,
        }),
      );

      return {
        exception: savedException,
        cancelledSessions,
        updatedSessions,
        affectedCount,
        notifications,
        pendingEmails,
      };
    });

    await this.dispatchEmails(txResult.pendingEmails);

    for (const sess of txResult.cancelledSessions) {
      this.realtimeBus.publish(actor.doctorId, {
        type: 'session.cancelled',
        sessionId: sess.id,
        chamberId: sess.chamberId,
        payload: { reason: 'schedule_exception' },
      });
    }
    for (const sess of txResult.updatedSessions) {
      this.realtimeBus.publish(actor.doctorId, {
        type: 'session.updated',
        sessionId: sess.id,
        chamberId: sess.chamberId,
        payload: { reason: 'schedule_exception' },
      });
    }

    const sessions = await this.ensureUpcomingSessions(actor.doctorId, 30);
    const finalState = await this.store.read();

    return {
      exception: txResult.exception,
      scheduleExceptions: finalState.scheduleExceptions.filter(
        (e) => e.doctorId === actor.doctorId,
      ),
      sessions,
      affectedCount: txResult.affectedCount,
      notifications: txResult.notifications,
    };
  }

  async addHoliday(actor: Actor | null, rawInput: AddHolidayInput) {
    assertDoctorActor(actor);

    const parsed = AddHolidayInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid holiday/leave details.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;

    if (input.chamberId) {
      const preState = await this.store.read();
      const chamber = preState.chambers.find(
        (c) => c.id === input.chamberId && c.doctorId === actor.doctorId,
      );
      if (!chamber) {
        throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
      }
    }

    if (input.action === 'preview') {
      const state = await this.store.read();
      const affectedSessions = state.sessions.filter(
        (s) =>
          s.doctorId === actor.doctorId &&
          s.date >= input.from &&
          s.date <= input.to &&
          (input.chamberId === null || s.chamberId === input.chamberId) &&
          s.status !== 'cancelled' &&
          s.status !== 'ended',
      );
      const affectedSessionIds = new Set(affectedSessions.map((s) => s.id));
      const affectedAppointments = state.appointments.filter(
        (a) =>
          a.doctorId === actor.doctorId &&
          affectedSessionIds.has(a.sessionId) &&
          ACTIVE_BOOKING_STATUSES.includes(a.status),
      );

      const bookingCountBySession = new Map<string, number>();
      for (const apt of affectedAppointments) {
        bookingCountBySession.set(
          apt.sessionId,
          (bookingCountBySession.get(apt.sessionId) ?? 0) + 1,
        );
      }

      return {
        action: 'preview' as const,
        affectedCount: affectedAppointments.length,
        affectedBookings: affectedAppointments.length,
        affectedSessionCount: affectedSessions.length,
        affectedSessions: affectedSessions.map((s) => ({
          id: s.id,
          chamberId: s.chamberId,
          date: s.date,
          startTime: s.startTime,
          endTime: s.endTime,
          bookedCount: bookingCountBySession.get(s.id) ?? 0,
        })),
      };
    }

    if (input.action === 'migrate_and_notify') {
      const todayUtc = new Date();
      const toDateUtc = addUtcDays(input.to, 0);
      const daysUntilEnd = Math.max(
        0,
        Math.ceil(
          (toDateUtc.getTime() - todayUtc.getTime()) / (24 * 60 * 60 * 1000),
        ),
      );
      await this.ensureUpcomingSessions(
        actor.doctorId,
        Math.min(90, Math.max(30, daysUntilEnd + 21)),
      );

      const result = await this.store.withTransaction((state) => {
        const nowIso = new Date().toISOString();
        const holiday = HolidaySchema.parse({
          id: `hol-${randomUUID()}`,
          doctorId: actor.doctorId,
          chamberId: input.chamberId ?? null,
          from: input.from,
          to: input.to,
          message: input.message,
          createdAt: nowIso,
        });
        state.holidays.push(holiday);

        const affectedSessions = state.sessions.filter(
          (s) =>
            s.doctorId === actor.doctorId &&
            s.date >= input.from &&
            s.date <= input.to &&
            (input.chamberId === null || s.chamberId === input.chamberId) &&
            s.status !== 'cancelled' &&
            s.status !== 'ended',
        );
        const affectedSessionIds = new Set(affectedSessions.map((s) => s.id));
        const affectedSessionMap = new Map(
          affectedSessions.map((s) => [s.id, s]),
        );

        const affectedAppointments = state.appointments
          .filter(
            (a) =>
              a.doctorId === actor.doctorId &&
              affectedSessionIds.has(a.sessionId) &&
              ACTIVE_BOOKING_STATUSES.includes(a.status),
          )
          .sort((a, b) => {
            const sessA = affectedSessionMap.get(a.sessionId);
            const sessB = affectedSessionMap.get(b.sessionId);
            const dateCmp = (sessA?.date ?? '').localeCompare(sessB?.date ?? '');
            if (dateCmp !== 0) return dateCmp;
            const timeCmp = (sessA?.startTime ?? '').localeCompare(
              sessB?.startTime ?? '',
            );
            if (timeCmp !== 0) return timeCmp;
            if (a.queueOrder !== b.queueOrder) {
              return a.queueOrder - b.queueOrder;
            }
            return a.serial - b.serial;
          });

        const chamberMap = new Map(
          state.chambers
            .filter((c) => c.doctorId === actor.doctorId)
            .map((c) => [c.id, c]),
        );

        for (const session of affectedSessions) {
          session.status = 'cancelled';
        }

        const notifications: Notification[] = [];
      const pendingEmails: SendEmailInput[] = [];
      const doctor = state.doctors.find((d) => d.id === actor.doctorId);
        const migratedBookings: Array<{
          appointmentId: string;
          previousSessionId: string;
          targetSessionId: string;
          targetDate: string;
          targetStartTime: string;
          newSerial: number;
          patientName: string;
        }> = [];
        const touchedTargets = new Map<string, { id: string; chamberId: string }>();
        let cancelledFallbackCount = 0;

        for (const apt of affectedAppointments) {
          const chamber = chamberMap.get(apt.chamberId);
          const sourceSession = affectedSessionMap.get(apt.sessionId);

          const targetSession = state.sessions
            .filter(
              (s) =>
                s.doctorId === actor.doctorId &&
                s.chamberId === apt.chamberId &&
                s.date > input.to &&
                s.status === 'open' &&
                !affectedSessionIds.has(s.id) &&
                !isDateOnHoliday(state, actor.doctorId, apt.chamberId, s.date),
            )
            .sort((a, b) =>
              a.date !== b.date
                ? a.date.localeCompare(b.date)
                : a.startTime.localeCompare(b.startTime),
            )[0];

          if (targetSession) {
            // Increment capacity if target session is full (rollover override)
            if (targetSession.booked >= targetSession.capacity) {
              targetSession.capacity += 1;
            }
            if (apt.source === 'online') {
              if (targetSession.onlineBooked >= targetSession.onlineCapacity) {
                targetSession.onlineCapacity += 1;
              }
              targetSession.onlineBooked += 1;
              if (sourceSession) {
                sourceSession.onlineBooked = Math.max(
                  0,
                  sourceSession.onlineBooked - 1,
                );
              }
            } else {
              if (targetSession.walkInBooked >= targetSession.walkInCapacity) {
                targetSession.walkInCapacity += 1;
              }
              targetSession.walkInBooked += 1;
              if (sourceSession) {
                sourceSession.walkInBooked = Math.max(
                  0,
                  sourceSession.walkInBooked - 1,
                );
              }
            }

            targetSession.lastSerial += 1;
            targetSession.booked += 1;
            targetSession.capacity = Math.max(
              targetSession.capacity,
              targetSession.onlineCapacity + targetSession.walkInCapacity,
              targetSession.booked,
            );
            if (sourceSession) {
              sourceSession.booked = Math.max(0, sourceSession.booked - 1);
            }

            const previousSessionId = apt.sessionId;
            apt.sessionId = targetSession.id;
            apt.serial = targetSession.lastSerial;
            apt.queueOrder = targetSession.lastSerial * 100;
            apt.status = 'booked';
            apt.updatedAt = nowIso;

            migratedBookings.push({
              appointmentId: apt.id,
              previousSessionId,
              targetSessionId: targetSession.id,
              targetDate: targetSession.date,
              targetStartTime: targetSession.startTime,
              newSerial: apt.serial,
              patientName: apt.patientSnapshot.name,
            });
            touchedTargets.set(targetSession.id, {
              id: targetSession.id,
              chamberId: targetSession.chamberId,
            });

            const msg = `Chamber at ${chamber?.name.en ?? 'clinic'} is closed (${input.from} to ${input.to}): ${input.message.en}. Your appointment has been moved to ${targetSession.date} (${targetSession.startTime}) with new Serial #${apt.serial}. Track: /booking/${apt.trackingToken}`;
            notifications.push(
              this.smsAdapter.queueSmsInState(state, {
                doctorId: actor.doctorId,
                appointmentId: apt.id,
                recipientPhone: apt.patientSnapshot.phone,
                template: 'holiday_rescheduled',
                message: msg,
              }),
            );
            if (apt.patientSnapshot.email) {
              pendingEmails.push({
                doctorId: actor.doctorId,
                appointmentId: apt.id,
                recipientEmail: apt.patientSnapshot.email,
                subject: `Appointment Rescheduled — New Serial #${apt.serial}`,
                template: 'holiday_rescheduled',
                message: `Dear ${apt.patientSnapshot.name},\n\n${msg}`,
                doctorName: doctor?.name.en,
                actionUrl: `/booking/${apt.trackingToken}`,
                actionLabel: 'Track New Serial',
                isDemo: doctor?.isDemo,
              });
            }
          } else {
            apt.status = 'cancelled';
            apt.updatedAt = nowIso;
            cancelledFallbackCount += 1;
            const msg = `Chamber at ${chamber?.name.en ?? 'clinic'} is closed (${input.from} to ${input.to}): ${input.message.en}. Serial #${apt.serial} has been cancelled.`;
            notifications.push(
              this.smsAdapter.queueSmsInState(state, {
                doctorId: actor.doctorId,
                appointmentId: apt.id,
                recipientPhone: apt.patientSnapshot.phone,
                template: 'holiday_cancelled',
                message: msg,
              }),
            );
            if (apt.patientSnapshot.email) {
              pendingEmails.push({
                doctorId: actor.doctorId,
                appointmentId: apt.id,
                recipientEmail: apt.patientSnapshot.email,
                subject: `Holiday Notice (${input.from} to ${input.to}) — Serial #${apt.serial} Cancelled`,
                template: 'holiday_cancelled',
                message: `Dear ${apt.patientSnapshot.name},\n\n${msg}`,
                doctorName: doctor?.name.en,
                actionUrl: '/schedule',
                actionLabel: 'View Upcoming Sessions',
                isDemo: doctor?.isDemo,
              });
            }
          }
        }

        if (doctor?.email) {
          pendingEmails.push({
            doctorId: actor.doctorId,
            recipientEmail: doctor.email,
            subject: `Leave Added (${input.from} to ${input.to}) — ${migratedBookings.length} Moved, ${cancelledFallbackCount} Cancelled`,
            template: 'holiday_summary',
            message: `Doctor leave (${input.from} to ${input.to}) was added with automatic migration: ${input.message.en}.\nSessions closed: ${affectedSessions.length}\nAffected bookings: ${affectedAppointments.length}\nRescheduled: ${migratedBookings.length}\nCancelled (no open slot): ${cancelledFallbackCount}`,
            doctorName: doctor.name.en,
            actionUrl: '/panel/doctor',
            actionLabel: 'Open Doctor Dashboard',
            isDemo: doctor.isDemo,
          });
        }

        state.auditLogs.push(
          AuditLogSchema.parse({
            id: `aud-${randomUUID()}`,
            doctorId: actor.doctorId,
            actorId: actor.accountId,
            actorRole: actor.role,
            action: 'holiday_added',
            targetType: 'holiday',
            targetId: holiday.id,
            metadata: {
              from: holiday.from,
              to: holiday.to,
              chamberId: holiday.chamberId,
              mode: 'migrate_and_notify',
              cancelledSessionCount: affectedSessions.length,
              affectedBookings: affectedAppointments.length,
              migratedBookings: migratedBookings.length,
              cancelledFallbackCount,
            },
            at: nowIso,
          }),
        );

        return {
          action: 'migrate_and_notify' as const,
          holiday,
          affectedCount: affectedAppointments.length,
          affectedBookings: affectedAppointments.length,
          migratedCount: migratedBookings.length,
          cancelledFallbackCount,
          migratedBookings,
          cancelledSessions: affectedSessions.map((s) => ({
            id: s.id,
            chamberId: s.chamberId,
          })),
          touchedTargets: Array.from(touchedTargets.values()),
          notifications,
          pendingEmails,
        };
      });

      await this.dispatchEmails(result.pendingEmails);

      for (const session of result.cancelledSessions) {
        this.realtimeBus.publish(actor.doctorId, {
          type: 'session.cancelled',
          sessionId: session.id,
          chamberId: session.chamberId,
          payload: { reason: 'holiday' },
        });
      }
      for (const target of result.touchedTargets) {
        this.realtimeBus.publish(actor.doctorId, {
          type: 'session.updated',
          sessionId: target.id,
          chamberId: target.chamberId,
          payload: { reason: 'holiday_migration' },
        });
      }

      return {
        action: result.action,
        holiday: result.holiday,
        affectedCount: result.affectedCount,
        affectedBookings: result.affectedBookings,
        migratedCount: result.migratedCount,
        cancelledFallbackCount: result.cancelledFallbackCount,
        migratedBookings: result.migratedBookings,
        cancelledSessions: result.cancelledSessions,
        notifications: result.notifications,
      };
    }

    const result = await this.store.withTransaction((state) => {
      const nowIso = new Date().toISOString();
      const holiday = HolidaySchema.parse({
        id: `hol-${randomUUID()}`,
        doctorId: actor.doctorId,
        chamberId: input.chamberId ?? null,
        from: input.from,
        to: input.to,
        message: input.message,
        createdAt: nowIso,
      });
      state.holidays.push(holiday);

      const affectedSessions = state.sessions.filter(
        (s) =>
          s.doctorId === actor.doctorId &&
          s.date >= input.from &&
          s.date <= input.to &&
          (input.chamberId === null || s.chamberId === input.chamberId) &&
          s.status !== 'cancelled' &&
          s.status !== 'ended',
      );
      const affectedSessionIds = new Set(affectedSessions.map((s) => s.id));

      const affectedAppointments = state.appointments.filter(
        (a) =>
          a.doctorId === actor.doctorId &&
          affectedSessionIds.has(a.sessionId) &&
          ACTIVE_BOOKING_STATUSES.includes(a.status),
      );

      const chamberMap = new Map(
        state.chambers
          .filter((c) => c.doctorId === actor.doctorId)
          .map((c) => [c.id, c]),
      );

      for (const session of affectedSessions) {
        session.status = 'cancelled';
      }

      const notifications: Notification[] = [];
      const pendingEmails: SendEmailInput[] = [];
      const doctor = state.doctors.find((d) => d.id === actor.doctorId);
      for (const apt of affectedAppointments) {
        apt.status = 'cancelled';
        apt.updatedAt = nowIso;
        const chamber = chamberMap.get(apt.chamberId);
        const msg = `Chamber at ${chamber?.name.en ?? 'clinic'} is closed (${input.from} to ${input.to}): ${input.message.en}. Serial #${apt.serial} has been cancelled.`;
        notifications.push(
          this.smsAdapter.queueSmsInState(state, {
            doctorId: actor.doctorId,
            appointmentId: apt.id,
            recipientPhone: apt.patientSnapshot.phone,
            template: 'holiday_cancelled',
            message: msg,
          }),
        );
        if (apt.patientSnapshot.email) {
          pendingEmails.push({
            doctorId: actor.doctorId,
            appointmentId: apt.id,
            recipientEmail: apt.patientSnapshot.email,
            subject: `Holiday Notice (${input.from} to ${input.to}) — Serial #${apt.serial} Cancelled`,
            template: 'holiday_cancelled',
            message: `Dear ${apt.patientSnapshot.name},\n\n${msg}`,
            doctorName: doctor?.name.en,
            actionUrl: '/schedule',
            actionLabel: 'View Upcoming Sessions',
            isDemo: doctor?.isDemo,
          });
        }
      }
      if (doctor?.email) {
        pendingEmails.push({
          doctorId: actor.doctorId,
          recipientEmail: doctor.email,
          subject: `Leave Added (${input.from} to ${input.to}) — ${affectedAppointments.length} Cancelled`,
          template: 'holiday_summary',
          message: `Doctor leave (${input.from} to ${input.to}) was added: ${input.message.en}.\nSessions cancelled: ${affectedSessions.length}\nAffected bookings cancelled: ${affectedAppointments.length}`,
          doctorName: doctor.name.en,
          actionUrl: '/panel/doctor',
          actionLabel: 'Open Doctor Dashboard',
          isDemo: doctor.isDemo,
        });
      }

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'holiday_added',
          targetType: 'holiday',
          targetId: holiday.id,
          metadata: {
            from: holiday.from,
            to: holiday.to,
            chamberId: holiday.chamberId,
            cancelledSessionCount: affectedSessions.length,
            affectedBookings: affectedAppointments.length,
          },
          at: nowIso,
        }),
      );

      return {
        action: 'cancel_and_notify' as const,
        holiday,
        affectedCount: affectedAppointments.length,
        affectedBookings: affectedAppointments.length,
        cancelledSessions: affectedSessions.map((s) => ({
          id: s.id,
          chamberId: s.chamberId,
        })),
        notifications,
        pendingEmails,
      };
    });

    await this.dispatchEmails(result.pendingEmails);

    for (const session of result.cancelledSessions) {
      this.realtimeBus.publish(actor.doctorId, {
        type: 'session.cancelled',
        sessionId: session.id,
        chamberId: session.chamberId,
        payload: { reason: 'holiday' },
      });
    }

    return {
      action: result.action,
      holiday: result.holiday,
      affectedCount: result.affectedCount,
      affectedBookings: result.affectedBookings,
      cancelledSessions: result.cancelledSessions,
      notifications: result.notifications,
    };
  }
}

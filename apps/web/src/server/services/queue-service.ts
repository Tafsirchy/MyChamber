import { randomUUID } from 'node:crypto';
import {
  AppointmentStatusSchema,
  AuditLogSchema,
  canTransitionStatus,
  getDhakaTodayDate,
  type Appointment,
  type AppointmentStatus,
  type Chamber,
  type Notification,
  type Session,
} from '@mychamber/shared';
import { z } from 'zod';
import type {
  Actor,
  DataStore,
  DatabaseState,
  EmailAdapter,
  QueueUndoSnapshot,
  RealtimeBus,
  SendEmailInput,
  SmsAdapter,
} from '../adapters/types';
import { DomainError } from './booking-service';

const MAX_UNDO_SNAPSHOTS_PER_SESSION = 10;

const UNSETTLED_STATUSES: readonly AppointmentStatus[] = [
  'booked',
  'arrived',
  'in_consultation',
  'skipped',
];

export const EndSessionSettlementSchema = z.object({
  appointmentId: z.string().min(1),
  action: z.enum(['no_show', 'cancelled', 'reschedule', 'done']),
  targetSessionId: z.string().min(1).optional(),
});

export const EndSessionInputSchema = z.object({
  countedCash: z.number().nonnegative(),
  settlements: z.array(EndSessionSettlementSchema).default([]),
  notes: z.string().trim().max(1000).optional(),
});
export type EndSessionInput = z.input<typeof EndSessionInputSchema>;

function assertActor(actor: Actor | null): asserts actor is Actor {
  if (!actor) {
    throw new DomainError('UNAUTHORIZED', 'Authentication is required.', 401);
  }
}

function assertChamberAccess(actor: Actor, chamberId: string): void {
  if (actor.role === 'assistant' && !actor.chamberIds.includes(chamberId)) {
    throw new DomainError(
      'FORBIDDEN_CHAMBER',
      'You do not have permission to manage this chamber.',
      403,
    );
  }
}

function assertSessionMutable(session: Session | undefined): asserts session is Session {
  if (!session) {
    throw new DomainError('SESSION_NOT_FOUND', 'Session not found.', 404);
  }
  if (session.status === 'ended' || session.status === 'cancelled') {
    throw new DomainError(
      'SESSION_LOCKED',
      `Session is ${session.status} and cannot be modified.`,
      409,
    );
  }
}

function saveUndoSnapshot(
  state: DatabaseState,
  session: Session,
  action: string,
  nowIso: string,
): void {
  const snapshot: QueueUndoSnapshot = {
    id: `undo-${randomUUID()}`,
    doctorId: session.doctorId,
    sessionId: session.id,
    action,
    session: structuredClone(session),
    appointments: structuredClone(
      state.appointments.filter(
        (a) => a.doctorId === session.doctorId && a.sessionId === session.id,
      ),
    ),
    createdAt: nowIso,
  };

  state.undoSnapshots.push(snapshot);

  const sessionSnapshots = state.undoSnapshots.filter(
    (s) => s.doctorId === session.doctorId && s.sessionId === session.id,
  );
  if (sessionSnapshots.length > MAX_UNDO_SNAPSHOTS_PER_SESSION) {
    const oldestIds = new Set(
      sessionSnapshots
        .slice(0, sessionSnapshots.length - MAX_UNDO_SNAPSHOTS_PER_SESSION)
        .map((s) => s.id),
    );
    state.undoSnapshots = state.undoSnapshots.filter((s) => !oldestIds.has(s.id));
  }
}

function appendAuditLog(
  state: DatabaseState,
  actor: Actor,
  action: string,
  targetType: string,
  targetId: string,
  nowIso: string,
  metadata?: Record<string, unknown>,
): void {
  state.auditLogs.push(
    AuditLogSchema.parse({
      id: `aud-${randomUUID()}`,
      doctorId: actor.doctorId,
      actorId: actor.accountId,
      actorRole: actor.role,
      action,
      targetType,
      targetId,
      metadata,
      at: nowIso,
    }),
  );
}

function sortQueueAppointments(appointments: Appointment[]): Appointment[] {
  return [...appointments].sort((a, b) => {
    if (a.queueOrder !== b.queueOrder) {
      return a.queueOrder - b.queueOrder;
    }
    return a.serial - b.serial;
  });
}

function computeExpectedCash(
  state: DatabaseState,
  doctorId: string,
  session: Session,
): number {
  const paymentTotal = state.payments
    .filter((p) => p.doctorId === doctorId && p.sessionId === session.id)
    .reduce((sum, p) => sum + p.amount, 0);
  return Math.max(paymentTotal, session.expectedCash ?? 0);
}

function sanitizeSessionForActor(
  session: Session,
  canViewCash: boolean,
): Session {
  if (canViewCash) {
    return session;
  }
  const {
    expectedCash: _expected,
    countedCash: _counted,
    cashVariance: _variance,
    ...rest
  } = session;
  return rest;
}

/**
 * Manages live chamber queue transitions, Next/Undo/Skip/Priority, session delays/cancellations,
 * End Session settlement reconciliation, and privacy-safe public/waiting-room status views.
 */
export class QueueService {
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

  async getTodayWorkspace(actor: Actor | null, chamberId?: string) {
    assertActor(actor);

    const state = await this.store.read();
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    if (chamberId) {
      const targetChamber = state.chambers.find(
        (c) => c.id === chamberId && c.doctorId === actor.doctorId && c.active,
      );
      if (!targetChamber) {
        throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
      }
      assertChamberAccess(actor, chamberId);
    }

    const allowedChambers = state.chambers.filter(
      (c) =>
        c.doctorId === actor.doctorId &&
        c.active &&
        (actor.role !== 'assistant' || actor.chamberIds.includes(c.id)),
    );
    const allowedChamberIds = new Set(
      chamberId ? [chamberId] : allowedChambers.map((c) => c.id),
    );

    const todayStr = getDhakaTodayDate();
    const canViewCash =
      actor.role !== 'assistant' || doctor.assistantPermissions.canViewCash;

    const todaySessions = state.sessions
      .filter(
        (s) =>
          s.doctorId === actor.doctorId &&
          s.date === todayStr &&
          allowedChamberIds.has(s.chamberId),
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((s) => sanitizeSessionForActor(s, canViewCash));

    const openFutureSessions = state.sessions
      .filter(
        (s) =>
          s.doctorId === actor.doctorId &&
          s.date >= todayStr &&
          s.status === 'open' &&
          allowedChamberIds.has(s.chamberId),
      )
      .sort((a, b) =>
        a.date !== b.date
          ? a.date.localeCompare(b.date)
          : a.startTime.localeCompare(b.startTime),
      )
      .map((s) => sanitizeSessionForActor(s, canViewCash));

    const activeSession =
      todaySessions.find((s) => s.status === 'open' || s.status === 'paused') ??
      todaySessions[0] ??
      null;

    const appointments = activeSession
      ? sortQueueAppointments(
          state.appointments.filter(
            (a) =>
              a.doctorId === actor.doctorId && a.sessionId === activeSession.id,
          ),
        )
      : [];

    const canUndo = activeSession
      ? state.undoSnapshots.some(
          (u) => u.doctorId === actor.doctorId && u.sessionId === activeSession.id,
        )
      : false;

    const chamberMap = new Map<string, Chamber>(
      allowedChambers.map((c) => [c.id, c]),
    );

    const activeChamber = activeSession
      ? (chamberMap.get(activeSession.chamberId) ?? null)
      : null;

    const pendingDoorRequests = activeSession
      ? state.doorRequests
          .filter(
            (r) =>
              r.doctorId === actor.doctorId &&
              r.sessionId === activeSession.id &&
              r.status === 'pending_door' &&
              (actor.role !== 'assistant' ||
                actor.chamberIds.includes(r.chamberId)),
          )
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      : [];

    return {
      date: todayStr,
      doctor: {
        id: doctor.id,
        name: doctor.name,
        lateSkipOffset: doctor.lateSkipOffset,
        assistantPermissions: doctor.assistantPermissions,
      },
      cashVisible: canViewCash,
      chambers: allowedChambers,
      sessions: todaySessions,
      upcomingOpenSessions: openFutureSessions,
      activeSession,
      activeChamber,
      appointments,
      pendingDoorRequests,
      canUndo,
    };
  }

  async getPublicQueueStatus(doctorId: string, token: string) {
    const trimmedToken = token.trim();
    if (!trimmedToken) {
      throw new DomainError('INVALID_TOKEN', 'Tracking token is required.', 400);
    }

    const state = await this.store.read();
    const appointment = state.appointments.find(
      (a) => a.doctorId === doctorId && a.trackingToken === trimmedToken,
    );
    if (!appointment) {
      throw new DomainError(
        'APPOINTMENT_NOT_FOUND',
        'Booking with this tracking token was not found.',
        404,
      );
    }

    const session = state.sessions.find(
      (s) => s.id === appointment.sessionId && s.doctorId === doctorId,
    );
    const chamber = state.chambers.find(
      (c) => c.id === appointment.chamberId && c.doctorId === doctorId,
    );
    const doctor = state.doctors.find((d) => d.id === doctorId);

    if (!session || !chamber || !doctor) {
      throw new DomainError('SESSION_NOT_FOUND', 'Session details not found.', 404);
    }

    const isTerminalOrInRoom =
      appointment.status === 'done' ||
      appointment.status === 'cancelled' ||
      appointment.status === 'no_show' ||
      appointment.status === 'in_consultation';

    const patientsAhead = isTerminalOrInRoom
      ? 0
      : state.appointments.filter(
          (a) =>
            a.doctorId === doctorId &&
            a.sessionId === session.id &&
            a.id !== appointment.id &&
            (a.status === 'arrived' ||
              a.status === 'booked' ||
              a.status === 'in_consultation') &&
            a.queueOrder < appointment.queueOrder,
        ).length;

    const estimatedWaitMinutes = isTerminalOrInRoom
      ? 0
      : Math.max(
          0,
          patientsAhead * chamber.avgConsultMinutes + session.delayMinutes,
        );

    return {
      trackingToken: appointment.trackingToken,
      serial: appointment.serial,
      status: appointment.status,
      visitType: appointment.visitType,
      patientName: appointment.patientSnapshot.name,
      feeExpected: appointment.feeExpected,
      feePaid: appointment.feePaid,
      doctorName: doctor.name,
      chamberName: chamber.name,
      chamberArea: chamber.area,
      chamberAddress: chamber.address,
      chamberPhone: chamber.contactPhone,
      sessionId: session.id,
      sessionDate: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
      sessionStatus: session.status,
      delayMinutes: session.delayMinutes,
      currentSerial: session.currentSerial,
      patientsAhead,
      estimatedWaitMinutes,
      isEstimate: true as const,
      estimateDisclaimer: {
        en: 'Estimated wait time only; actual consultation duration varies by clinical need.',
        bn: 'এটি শুধুমাত্র আনুমানিক অপেক্ষার সময়; রোগীর প্রয়োজন অনুযায়ী সময় কম-বেশি হতে পারে।',
      },
      canCancel: canTransitionStatus(appointment.status, 'cancelled'),
      uploadedReports: state.reports
        .filter(
          (r) =>
            r.doctorId === doctorId &&
            r.appointmentId === appointment.id &&
            Date.now() <= Date.parse(r.deleteAfter),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r) => ({
          id: r.id,
          fileName: r.fileName,
          mimeType: r.mimeType,
          size: r.size,
          createdAt: r.createdAt,
          deleteAfter: r.deleteAfter,
        })),
    };
  }

  async getWaitingRoomQueue(doctorId: string, chamberId?: string) {
    const state = await this.store.read();
    const doctor = state.doctors.find(
      (d) => d.id === doctorId && d.status === 'active',
    );
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const todayStr = getDhakaTodayDate();
    const matchingSessions = state.sessions
      .filter(
        (s) =>
          s.doctorId === doctorId &&
          s.date === todayStr &&
          (!chamberId || s.chamberId === chamberId),
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const targetSessions =
      matchingSessions.length > 0
        ? matchingSessions
        : state.sessions
            .filter(
              (s) =>
                s.doctorId === doctorId &&
                s.date >= todayStr &&
                s.status !== 'cancelled' &&
                (!chamberId || s.chamberId === chamberId),
            )
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(0, 1);

    const chamberMap = new Map(
      state.chambers
        .filter((c) => c.doctorId === doctorId)
        .map((c) => [c.id, c]),
    );

    // Strictly emit serial numbers & session/delay status ONLY — zero patient names or phones.
    const sessions = targetSessions.map((session) => {
      const chamber = chamberMap.get(session.chamberId);
      const sessionApts = sortQueueAppointments(
        state.appointments.filter(
          (a) => a.doctorId === doctorId && a.sessionId === session.id,
        ),
      );

      const inConsultation = sessionApts.find(
        (a) => a.status === 'in_consultation',
      );
      const waitingSerials = sessionApts
        .filter((a) => a.status === 'arrived' || a.status === 'booked')
        .map((a) => ({
          serial: a.serial,
          status: a.status,
          isPriority: Boolean(a.priorityReason),
        }));
      const skippedSerials = sessionApts
        .filter((a) => a.status === 'skipped')
        .map((a) => a.serial);

      return {
        sessionId: session.id,
        chamberId: session.chamberId,
        chamberName: chamber?.name ?? null,
        chamberArea: chamber?.area ?? null,
        date: session.date,
        startTime: session.startTime,
        endTime: session.endTime,
        status: session.status,
        delayMinutes: session.delayMinutes,
        currentSerial: inConsultation?.serial ?? session.currentSerial,
        waitingSerials,
        skippedSerials,
      };
    });

    return {
      doctorName: doctor.name,
      specialty: doctor.specialty,
      isDemo: doctor.isDemo,
      sessions,
    };
  }

  async transitionAppointment(
    appointmentId: string,
    targetStatusInput: AppointmentStatus,
    actor: Actor | null,
  ) {
    assertActor(actor);

    const parsedStatus = AppointmentStatusSchema.safeParse(targetStatusInput);
    if (!parsedStatus.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid target appointment status.',
        400,
      );
    }
    const targetStatus = parsedStatus.data;

    const result = await this.store.withTransaction((state) => {
      const appointment = state.appointments.find(
        (a) => a.id === appointmentId && a.doctorId === actor.doctorId,
      );
      if (!appointment) {
        throw new DomainError(
          'APPOINTMENT_NOT_FOUND',
          'Appointment not found.',
          404,
        );
      }

      assertChamberAccess(actor, appointment.chamberId);

      const session = state.sessions.find(
        (s) => s.id === appointment.sessionId && s.doctorId === actor.doctorId,
      );
      assertSessionMutable(session);

      if (!canTransitionStatus(appointment.status, targetStatus)) {
        throw new DomainError(
          'INVALID_STATUS_TRANSITION',
          `Cannot transition appointment from '${appointment.status}' to '${targetStatus}'.`,
          409,
        );
      }

      const nowIso = new Date().toISOString();
      saveUndoSnapshot(
        state,
        session,
        `transition_${targetStatus}`,
        nowIso,
      );

      appointment.status = targetStatus;
      appointment.updatedAt = nowIso;

      const patient = state.patients.find(
        (p) => p.id === appointment.patientId && p.doctorId === actor.doctorId,
      );

      if (targetStatus === 'in_consultation') {
        appointment.calledAt = nowIso;
        session.currentSerial = appointment.serial;
      } else if (targetStatus === 'done') {
        appointment.doneAt = nowIso;
        if (patient) {
          patient.lastVisitAt = nowIso;
        }
      } else if (targetStatus === 'no_show') {
        if (patient) {
          patient.noShowCount += 1;
        }
      } else if (targetStatus === 'cancelled') {
        session.booked = Math.max(0, session.booked - 1);
        if (appointment.source === 'online') {
          session.onlineBooked = Math.max(0, session.onlineBooked - 1);
        } else {
          session.walkInBooked = Math.max(0, session.walkInBooked - 1);
        }
      }

      appendAuditLog(
        state,
        actor,
        `appointment_${targetStatus}`,
        'appointment',
        appointment.id,
        nowIso,
        { sessionId: session.id, serial: appointment.serial },
      );

      return { appointment, session };
    });

    this.realtimeBus.publish(actor.doctorId, {
      type: 'queue.updated',
      sessionId: result.session.id,
      chamberId: result.session.chamberId,
      payload: {
        appointmentId: result.appointment.id,
        status: result.appointment.status,
        currentSerial: result.session.currentSerial,
      },
    });

    return result;
  }

  async next(
    sessionId: string,
    actor: Actor | null,
    options: { callBookedAnyway?: boolean } = {},
  ) {
    assertActor(actor);

    const result = await this.store.withTransaction((state) => {
      const session = state.sessions.find(
        (s) => s.id === sessionId && s.doctorId === actor.doctorId,
      );
      assertSessionMutable(session);
      assertChamberAccess(actor, session.chamberId);

      const sessionApts = sortQueueAppointments(
        state.appointments.filter(
          (a) => a.doctorId === actor.doctorId && a.sessionId === session.id,
        ),
      );

      const activeInConsult = sessionApts.find(
        (a) => a.status === 'in_consultation',
      );
      const arrivedQueue = sessionApts.filter((a) => a.status === 'arrived');
      const bookedQueue = sessionApts.filter((a) => a.status === 'booked');

      let nextCandidate: Appointment | undefined = arrivedQueue[0];
      if (!nextCandidate) {
        if (bookedQueue.length > 0) {
          if (!options.callBookedAnyway) {
            throw new DomainError(
              'NO_ARRIVED_PATIENTS',
              'No arrived patients are waiting. Confirm to call a booked patient instead.',
              409,
              {
                bookedCount: bookedQueue.length,
                nextBookedSerial: bookedQueue[0]!.serial,
              },
            );
          }
          nextCandidate = bookedQueue[0];
        } else if (!activeInConsult) {
          throw new DomainError(
            'QUEUE_EMPTY',
            'No patients are waiting in this session.',
            409,
          );
        }
      }

      const nowIso = new Date().toISOString();
      saveUndoSnapshot(state, session, 'queue_next', nowIso);

      let completed: Appointment | null = null;
      if (activeInConsult) {
        activeInConsult.status = 'done';
        activeInConsult.doneAt = nowIso;
        activeInConsult.updatedAt = nowIso;
        const patient = state.patients.find(
          (p) =>
            p.id === activeInConsult.patientId && p.doctorId === actor.doctorId,
        );
        if (patient) {
          patient.lastVisitAt = nowIso;
        }
        completed = activeInConsult;
      }

      let called: Appointment | null = null;
      if (nextCandidate) {
        nextCandidate.status = 'in_consultation';
        nextCandidate.calledAt = nowIso;
        nextCandidate.updatedAt = nowIso;
        session.currentSerial = nextCandidate.serial;
        called = nextCandidate;
      }

      appendAuditLog(
        state,
        actor,
        'queue_next',
        'session',
        session.id,
        nowIso,
        {
          completedAppointmentId: completed?.id ?? null,
          calledAppointmentId: called?.id ?? null,
          currentSerial: session.currentSerial,
          callBookedAnyway: Boolean(options.callBookedAnyway),
        },
      );

      return { completed, called, session };
    });

    this.realtimeBus.publish(actor.doctorId, {
      type: 'queue.updated',
      sessionId: result.session.id,
      chamberId: result.session.chamberId,
      payload: {
        currentSerial: result.session.currentSerial,
        completedId: result.completed?.id ?? null,
        calledId: result.called?.id ?? null,
      },
    });

    return result;
  }

  async undo(sessionId: string, actor: Actor | null) {
    assertActor(actor);

    const result = await this.store.withTransaction((state) => {
      const session = state.sessions.find(
        (s) => s.id === sessionId && s.doctorId === actor.doctorId,
      );
      assertSessionMutable(session);
      assertChamberAccess(actor, session.chamberId);

      const snapshotIdx = [...state.undoSnapshots]
        .reverse()
        .findIndex(
          (u) => u.doctorId === actor.doctorId && u.sessionId === session.id,
        );
      if (snapshotIdx === -1) {
        throw new DomainError(
          'NOTHING_TO_UNDO',
          'No previous queue action is available to undo.',
          409,
        );
      }

      const realIdx = state.undoSnapshots.length - 1 - snapshotIdx;
      const [snapshot] = state.undoSnapshots.splice(realIdx, 1);
      if (!snapshot) {
        throw new DomainError(
          'NOTHING_TO_UNDO',
          'No previous queue action is available to undo.',
          409,
        );
      }

      const sessionIdx = state.sessions.findIndex(
        (s) => s.id === session.id && s.doctorId === actor.doctorId,
      );
      state.sessions[sessionIdx] = structuredClone(snapshot.session);

      const remainingAppointments = state.appointments.filter(
        (a) => !(a.doctorId === actor.doctorId && a.sessionId === session.id),
      );
      const restoredAppointments = structuredClone(snapshot.appointments);
      state.appointments = [...remainingAppointments, ...restoredAppointments];

      const nowIso = new Date().toISOString();
      appendAuditLog(
        state,
        actor,
        'queue_undo',
        'session',
        session.id,
        nowIso,
        {
          undoneAction: snapshot.action,
          restoredSerial: snapshot.session.currentSerial,
        },
      );

      return {
        session: state.sessions[sessionIdx]!,
        appointments: sortQueueAppointments(restoredAppointments),
        undoneAction: snapshot.action,
      };
    });

    this.realtimeBus.publish(actor.doctorId, {
      type: 'queue.updated',
      sessionId: result.session.id,
      chamberId: result.session.chamberId,
      payload: {
        undoneAction: result.undoneAction,
        currentSerial: result.session.currentSerial,
      },
    });

    return result;
  }

  async skip(appointmentId: string, actor: Actor | null) {
    assertActor(actor);

    const result = await this.store.withTransaction((state) => {
      const appointment = state.appointments.find(
        (a) => a.id === appointmentId && a.doctorId === actor.doctorId,
      );
      if (!appointment) {
        throw new DomainError(
          'APPOINTMENT_NOT_FOUND',
          'Appointment not found.',
          404,
        );
      }
      assertChamberAccess(actor, appointment.chamberId);

      const session = state.sessions.find(
        (s) => s.id === appointment.sessionId && s.doctorId === actor.doctorId,
      );
      assertSessionMutable(session);

      if (!canTransitionStatus(appointment.status, 'skipped')) {
        throw new DomainError(
          'INVALID_STATUS_TRANSITION',
          `Cannot skip appointment while status is '${appointment.status}'.`,
          409,
        );
      }

      const doctor = state.doctors.find((d) => d.id === actor.doctorId);
      const chamber = state.chambers.find(
        (c) => c.id === appointment.chamberId && c.doctorId === actor.doctorId,
      );
      const offset = chamber?.lateSkipOffset ?? doctor?.lateSkipOffset ?? 2;

      const nowIso = new Date().toISOString();
      saveUndoSnapshot(state, session, 'queue_skip', nowIso);

      const afterQueue = sortQueueAppointments(
        state.appointments.filter(
          (a) =>
            a.doctorId === actor.doctorId &&
            a.sessionId === session.id &&
            a.id !== appointment.id &&
            (a.status === 'arrived' || a.status === 'booked') &&
            a.queueOrder > appointment.queueOrder,
        ),
      );

      if (afterQueue.length >= offset) {
        const prevApt = afterQueue[offset - 1]!;
        const nextApt = afterQueue[offset];
        appointment.queueOrder = nextApt
          ? (prevApt.queueOrder + nextApt.queueOrder) / 2
          : prevApt.queueOrder + 50;
      } else if (afterQueue.length > 0) {
        appointment.queueOrder = afterQueue[afterQueue.length - 1]!.queueOrder + 50;
      } else {
        appointment.queueOrder += offset * 100;
      }

      appointment.status = 'skipped';
      appointment.updatedAt = nowIso;

      appendAuditLog(
        state,
        actor,
        'queue_skip',
        'appointment',
        appointment.id,
        nowIso,
        {
          sessionId: session.id,
          offset,
          newQueueOrder: appointment.queueOrder,
        },
      );

      return { appointment, session };
    });

    this.realtimeBus.publish(actor.doctorId, {
      type: 'queue.updated',
      sessionId: result.session.id,
      chamberId: result.session.chamberId,
      payload: {
        appointmentId: result.appointment.id,
        status: result.appointment.status,
        queueOrder: result.appointment.queueOrder,
      },
    });

    return result;
  }

  async setPriority(
    appointmentId: string,
    reason: string,
    actor: Actor | null,
  ) {
    assertActor(actor);

    const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
    if (trimmedReason.length < 2) {
      throw new DomainError(
        'PRIORITY_REASON_REQUIRED',
        'A priority reason (at least 2 characters) is required.',
        400,
      );
    }

    const result = await this.store.withTransaction((state) => {
      const appointment = state.appointments.find(
        (a) => a.id === appointmentId && a.doctorId === actor.doctorId,
      );
      if (!appointment) {
        throw new DomainError(
          'APPOINTMENT_NOT_FOUND',
          'Appointment not found.',
          404,
        );
      }
      assertChamberAccess(actor, appointment.chamberId);

      const session = state.sessions.find(
        (s) => s.id === appointment.sessionId && s.doctorId === actor.doctorId,
      );
      assertSessionMutable(session);

      if (
        appointment.status !== 'booked' &&
        appointment.status !== 'arrived' &&
        appointment.status !== 'skipped'
      ) {
        throw new DomainError(
          'INVALID_STATUS_TRANSITION',
          `Cannot mark urgent priority while status is '${appointment.status}'.`,
          409,
        );
      }

      const nowIso = new Date().toISOString();
      saveUndoSnapshot(state, session, 'queue_priority', nowIso);

      const waitingOrders = state.appointments
        .filter(
          (a) =>
            a.doctorId === actor.doctorId &&
            a.sessionId === session.id &&
            a.id !== appointment.id &&
            (a.status === 'booked' ||
              a.status === 'arrived' ||
              a.status === 'skipped'),
        )
        .map((a) => a.queueOrder);

      if (waitingOrders.length > 0) {
        const minOrder = Math.min(...waitingOrders);
        if (appointment.queueOrder >= minOrder) {
          appointment.queueOrder =
            minOrder > 50 ? minOrder - 50 : minOrder / 2;
        }
      }

      appointment.priorityReason = trimmedReason;
      appointment.updatedAt = nowIso;

      appendAuditLog(
        state,
        actor,
        'queue_priority',
        'appointment',
        appointment.id,
        nowIso,
        {
          sessionId: session.id,
          serial: appointment.serial,
          priorityReason: trimmedReason,
          queueOrder: appointment.queueOrder,
        },
      );

      return { appointment, session };
    });

    this.realtimeBus.publish(actor.doctorId, {
      type: 'queue.updated',
      sessionId: result.session.id,
      chamberId: result.session.chamberId,
      payload: {
        appointmentId: result.appointment.id,
        priorityReason: result.appointment.priorityReason,
        queueOrder: result.appointment.queueOrder,
      },
    });

    return result;
  }

  async delaySession(
    sessionId: string,
    delayMinutesInput: number,
    actor: Actor | null,
  ) {
    assertActor(actor);

    const delayParsed = z
      .number()
      .int()
      .min(0)
      .max(360)
      .safeParse(delayMinutesInput);
    if (!delayParsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Delay minutes must be an integer between 0 and 360.',
        400,
      );
    }
    const delayMinutes = delayParsed.data;

    const result = await this.store.withTransaction((state) => {
      const session = state.sessions.find(
        (s) => s.id === sessionId && s.doctorId === actor.doctorId,
      );
      assertSessionMutable(session);
      assertChamberAccess(actor, session.chamberId);

      const chamber = state.chambers.find(
        (c) => c.id === session.chamberId && c.doctorId === actor.doctorId,
      );

      session.delayMinutes = delayMinutes;
      const nowIso = new Date().toISOString();

      const doctor = state.doctors.find((d) => d.id === actor.doctorId);
      const pendingEmails: SendEmailInput[] = [];
      const notifications: Notification[] = [];
      if (delayMinutes > 0) {
        const waitingApts = state.appointments.filter(
          (a) =>
            a.doctorId === actor.doctorId &&
            a.sessionId === session.id &&
            (a.status === 'booked' ||
              a.status === 'arrived' ||
              a.status === 'skipped'),
        );
        for (const apt of waitingApts) {
          const msg = `Notice: Chamber at ${chamber?.name.en ?? 'clinic'} (${session.date}) is delayed by ${delayMinutes} minutes. Your serial is #${apt.serial}.`;
          notifications.push(
            this.smsAdapter.queueSmsInState(state, {
              doctorId: actor.doctorId,
              appointmentId: apt.id,
              recipientPhone: apt.patientSnapshot.phone,
              template: 'session_delayed',
              message: msg,
            }),
          );
          if (apt.patientSnapshot.email) {
            pendingEmails.push({
              doctorId: actor.doctorId,
              appointmentId: apt.id,
              recipientEmail: apt.patientSnapshot.email,
              subject: `Session Delayed (+${delayMinutes} min) — ${chamber?.name.en ?? 'Chamber'}`,
              template: 'session_delayed',
              message: `Dear ${apt.patientSnapshot.name},\n\n${msg}`,
              doctorName: doctor?.name.en,
              actionUrl: `/booking/${apt.trackingToken}`,
              actionLabel: 'Check Live Queue',
              isDemo: doctor?.isDemo,
            });
          }
        }
        if (doctor?.email) {
          pendingEmails.push({
            doctorId: actor.doctorId,
            recipientEmail: doctor.email,
            subject: `Delay Alert Sent (+${delayMinutes} min) — ${chamber?.name.en ?? 'Chamber'}`,
            template: 'session_delayed_summary',
            message: `Session on ${session.date} at ${chamber?.name.en ?? 'clinic'} was marked delayed by ${delayMinutes} minutes. ${notifications.length} waiting patient(s) notified.`,
            doctorName: doctor.name.en,
            actionUrl: '/panel/today',
            actionLabel: 'Open Today Queue',
            isDemo: doctor.isDemo,
          });
        }
      }

      appendAuditLog(
        state,
        actor,
        'session_delayed',
        'session',
        session.id,
        nowIso,
        { delayMinutes, notifiedCount: notifications.length },
      );

      return {
        session,
        notifiedCount: notifications.length,
        notifications,
        pendingEmails,
      };
    });

    await this.dispatchEmails(result.pendingEmails);

    this.realtimeBus.publish(actor.doctorId, {
      type: 'session.delayed',
      sessionId: result.session.id,
      chamberId: result.session.chamberId,
      payload: {
        delayMinutes: result.session.delayMinutes,
      },
    });

    return {
      session: result.session,
      notifiedCount: result.notifiedCount,
      notifications: result.notifications,
    };
  }

  async cancelSession(
    sessionId: string,
    messageInput: string,
    actor: Actor | null,
  ) {
    assertActor(actor);

    const trimmedMessage =
      typeof messageInput === 'string' && messageInput.trim().length > 0
        ? messageInput.trim()
        : 'Chamber session has been cancelled due to unavoidable circumstances.';

    const result = await this.store.withTransaction((state) => {
      const session = state.sessions.find(
        (s) => s.id === sessionId && s.doctorId === actor.doctorId,
      );
      assertSessionMutable(session);
      assertChamberAccess(actor, session.chamberId);

      const chamber = state.chambers.find(
        (c) => c.id === session.chamberId && c.doctorId === actor.doctorId,
      );

      const nowIso = new Date().toISOString();
      session.status = 'cancelled';

      const activeApts = state.appointments.filter(
        (a) =>
          a.doctorId === actor.doctorId &&
          a.sessionId === session.id &&
          UNSETTLED_STATUSES.includes(a.status),
      );

      const doctor = state.doctors.find((d) => d.id === actor.doctorId);
      const pendingEmails: SendEmailInput[] = [];
      const notifications: Notification[] = [];
      for (const apt of activeApts) {
        apt.status = 'cancelled';
        apt.updatedAt = nowIso;
        const msg = `Chamber session at ${chamber?.name.en ?? 'clinic'} on ${session.date} is cancelled (Serial #${apt.serial}). ${trimmedMessage}`;
        notifications.push(
          this.smsAdapter.queueSmsInState(state, {
            doctorId: actor.doctorId,
            appointmentId: apt.id,
            recipientPhone: apt.patientSnapshot.phone,
            template: 'session_cancelled',
            message: msg,
          }),
        );
        if (apt.patientSnapshot.email) {
          pendingEmails.push({
            doctorId: actor.doctorId,
            appointmentId: apt.id,
            recipientEmail: apt.patientSnapshot.email,
            subject: `Session Cancelled (${session.date}) — ${chamber?.name.en ?? 'Chamber'}`,
            template: 'session_cancelled',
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
          subject: `Session Cancelled Summary — ${chamber?.name.en ?? 'Chamber'} (${session.date})`,
          template: 'session_cancelled_summary',
          message: `The session at ${chamber?.name.en ?? 'clinic'} on ${session.date} was cancelled. ${activeApts.length} booking(s) were cancelled and notified. Reason: ${trimmedMessage}`,
          doctorName: doctor.name.en,
          actionUrl: '/panel/doctor',
          actionLabel: 'Open Doctor Dashboard',
          isDemo: doctor.isDemo,
        });
      }

      appendAuditLog(
        state,
        actor,
        'session_cancelled',
        'session',
        session.id,
        nowIso,
        { message: trimmedMessage, cancelledCount: activeApts.length },
      );

      return {
        session,
        cancelledCount: activeApts.length,
        notifications,
        pendingEmails,
      };
    });

    await this.dispatchEmails(result.pendingEmails);

    this.realtimeBus.publish(actor.doctorId, {
      type: 'session.cancelled',
      sessionId: result.session.id,
      chamberId: result.session.chamberId,
      payload: {
        cancelledCount: result.cancelledCount,
      },
    });

    return {
      session: result.session,
      cancelledCount: result.cancelledCount,
      notifications: result.notifications,
    };
  }

  async endSession(
    sessionId: string,
    rawInput: EndSessionInput,
    actor: Actor | null,
  ) {
    assertActor(actor);

    const parsed = EndSessionInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid end session payload.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;

    const result = await this.store.withTransaction((state) => {
      const session = state.sessions.find(
        (s) => s.id === sessionId && s.doctorId === actor.doctorId,
      );
      assertSessionMutable(session);
      assertChamberAccess(actor, session.chamberId);

      const unsettled = state.appointments.filter(
        (a) =>
          a.doctorId === actor.doctorId &&
          a.sessionId === session.id &&
          UNSETTLED_STATUSES.includes(a.status),
      );

      const settlementMap = new Map(
        input.settlements.map((s) => [s.appointmentId, s]),
      );

      const missing = unsettled.filter((a) => !settlementMap.has(a.id));
      if (missing.length > 0) {
        throw new DomainError(
          'UNSETTLED_APPOINTMENTS',
          `${missing.length} unsettled appointment(s) remain. Settle all booked, arrived, in-consultation, or skipped patients before ending the session.`,
          400,
          {
            unsettledCount: missing.length,
            unsettledIds: missing.map((m) => m.id),
            unsettledSerials: missing.map((m) => m.serial),
          },
        );
      }

      const nowIso = new Date().toISOString();
      const chamber = state.chambers.find(
        (c) => c.id === session.chamberId && c.doctorId === actor.doctorId,
      );

      const notifications: Notification[] = [];
      const pendingEmails: SendEmailInput[] = [];
      const doctorForEmail = state.doctors.find((d) => d.id === actor.doctorId);

      for (const apt of unsettled) {
        const settlement = settlementMap.get(apt.id)!;
        const patient = state.patients.find(
          (p) => p.id === apt.patientId && p.doctorId === actor.doctorId,
        );

        if (settlement.action === 'no_show') {
          apt.status = 'no_show';
          apt.updatedAt = nowIso;
          if (patient) {
            patient.noShowCount += 1;
          }
        } else if (settlement.action === 'cancelled') {
          apt.status = 'cancelled';
          apt.updatedAt = nowIso;
          const msg = `Serial #${apt.serial} at ${chamber?.name.en ?? 'clinic'} on ${session.date} was cancelled at session close.`;
          notifications.push(
            this.smsAdapter.queueSmsInState(state, {
              doctorId: actor.doctorId,
              appointmentId: apt.id,
              recipientPhone: apt.patientSnapshot.phone,
              template: 'booking_cancelled',
              message: msg,
            }),
          );
          if (apt.patientSnapshot.email) {
            pendingEmails.push({
              doctorId: actor.doctorId,
              appointmentId: apt.id,
              recipientEmail: apt.patientSnapshot.email,
              subject: `Serial #${apt.serial} Cancelled — ${chamber?.name.en ?? 'Chamber'}`,
              template: 'booking_cancelled',
              message: `Dear ${apt.patientSnapshot.name},\n\n${msg}`,
              doctorName: doctorForEmail?.name.en,
              actionUrl: '/book',
              actionLabel: 'Book Next Session',
              isDemo: doctorForEmail?.isDemo,
            });
          }
        } else if (settlement.action === 'done') {
          apt.status = 'done';
          apt.doneAt = nowIso;
          apt.updatedAt = nowIso;
          if (patient) {
            patient.lastVisitAt = nowIso;
          }
        } else if (settlement.action === 'reschedule') {
          const targetSession = settlement.targetSessionId
            ? state.sessions.find(
                (s) =>
                  s.id === settlement.targetSessionId &&
                  s.doctorId === actor.doctorId &&
                  s.id !== session.id &&
                  s.status === 'open',
              )
            : state.sessions
                .filter(
                  (s) =>
                    s.doctorId === actor.doctorId &&
                    s.chamberId === session.chamberId &&
                    s.id !== session.id &&
                    s.date >= session.date &&
                    s.status === 'open',
                )
                .sort((a, b) =>
                  a.date !== b.date
                    ? a.date.localeCompare(b.date)
                    : a.startTime.localeCompare(b.startTime),
                )[0];

          if (!targetSession) {
            throw new DomainError(
              'NO_TARGET_SESSION_FOR_RESCHEDULE',
              'No open future session is available to reschedule unsettled patients.',
              409,
            );
          }
          assertChamberAccess(actor, targetSession.chamberId);

          // Capacity +1 rollover override if target session is already full
          if (targetSession.booked >= targetSession.capacity) {
            targetSession.capacity += 1;
          }
          if (apt.source === 'online') {
            if (targetSession.onlineBooked >= targetSession.onlineCapacity) {
              targetSession.onlineCapacity += 1;
            }
            targetSession.onlineBooked += 1;
            session.onlineBooked = Math.max(0, session.onlineBooked - 1);
          } else {
            if (targetSession.walkInBooked >= targetSession.walkInCapacity) {
              targetSession.walkInCapacity += 1;
            }
            targetSession.walkInBooked += 1;
            session.walkInBooked = Math.max(0, session.walkInBooked - 1);
          }

          targetSession.lastSerial += 1;
          targetSession.booked += 1;
          session.booked = Math.max(0, session.booked - 1);

          apt.sessionId = targetSession.id;
          apt.chamberId = targetSession.chamberId;
          apt.serial = targetSession.lastSerial;
          apt.queueOrder = targetSession.lastSerial * 100;
          apt.status = 'booked';
          apt.updatedAt = nowIso;

          const msg = `Your appointment was moved to ${targetSession.date} (${targetSession.startTime}) with new Serial #${apt.serial}. Track: /booking/${apt.trackingToken}`;
          notifications.push(
            this.smsAdapter.queueSmsInState(state, {
              doctorId: actor.doctorId,
              appointmentId: apt.id,
              recipientPhone: apt.patientSnapshot.phone,
              template: 'booking_rescheduled',
              message: msg,
            }),
          );
          if (apt.patientSnapshot.email) {
            pendingEmails.push({
              doctorId: actor.doctorId,
              appointmentId: apt.id,
              recipientEmail: apt.patientSnapshot.email,
              subject: `Appointment Rescheduled — New Serial #${apt.serial}`,
              template: 'booking_rescheduled',
              message: `Dear ${apt.patientSnapshot.name},\n\n${msg}`,
              doctorName: doctorForEmail?.name.en,
              actionUrl: `/booking/${apt.trackingToken}`,
              actionLabel: 'Track New Serial',
              isDemo: doctorForEmail?.isDemo,
            });
          }
        }
      }

      const expectedCash = computeExpectedCash(state, actor.doctorId, session);
      session.expectedCash = expectedCash;
      session.countedCash = input.countedCash;
      session.cashVariance = input.countedCash - expectedCash;
      session.status = 'ended';
      session.endedAt = nowIso;

      const doctor = doctorForEmail;
      const canViewCash =
        actor.role !== 'assistant' ||
        Boolean(doctor?.assistantPermissions.canViewCash);

      if (doctor?.email) {
        const doneCount = state.appointments.filter(
          (a) =>
            a.doctorId === actor.doctorId &&
            a.sessionId === session.id &&
            a.status === 'done',
        ).length;
        pendingEmails.push({
          doctorId: actor.doctorId,
          recipientEmail: doctor.email,
          subject: `Daily Closing Summary — ${chamber?.name.en ?? 'Chamber'} (${session.date})`,
          template: 'session_closing_summary',
          message: `Session closed at ${chamber?.name.en ?? 'clinic'} (${session.date}).\nCompleted visits: ${doneCount}\nUnsettled resolved: ${unsettled.length}\nExpected cash: ৳${expectedCash}\nCounted cash: ৳${input.countedCash}\nVariance: ৳${session.cashVariance}`,
          doctorName: doctor.name.en,
          actionUrl: '/panel/doctor',
          actionLabel: 'Open Doctor Dashboard',
          isDemo: doctor.isDemo,
        });
      }

      appendAuditLog(
        state,
        actor,
        'session_ended',
        'session',
        session.id,
        nowIso,
        {
          expectedCash,
          countedCash: input.countedCash,
          cashVariance: session.cashVariance,
          settledCount: unsettled.length,
          ...(input.notes ? { notes: input.notes } : {}),
        },
      );

      return {
        session,
        canViewCash,
        settledCount: unsettled.length,
        notifications,
        pendingEmails,
      };
    });

    await this.dispatchEmails(result.pendingEmails);

    this.realtimeBus.publish(actor.doctorId, {
      type: 'session.ended',
      sessionId: result.session.id,
      chamberId: result.session.chamberId,
      payload: {
        status: result.session.status,
        expectedCash: result.session.expectedCash,
        countedCash: result.session.countedCash,
        cashVariance: result.session.cashVariance,
      },
    });

    return {
      session: sanitizeSessionForActor(result.session, result.canViewCash),
      settledCount: result.settledCount,
      notifications: result.notifications,
    };
  }
}

import { randomBytes, randomUUID } from 'node:crypto';
import {
  AppointmentSchema,
  AuditLogSchema,
  DoorRequestInputSchema,
  DoorRequestSchema,
  PatientSchema,
  PaymentSchema,
  getDhakaTodayDate,
  suggestVisitFee,
  type Appointment,
  type Chamber,
  type Doctor,
  type DoorRequest,
  type DoorRequestStatus,
  type Gender,
  type Notification,
  type Patient,
  type Session,
  type VisitType,
} from '@mychamber/shared';
import { z } from 'zod';
import type {
  Actor,
  DataStore,
  DatabaseState,
  RealtimeBus,
  SmsAdapter,
} from '../adapters/types';
import { DEMO_DOCTOR_ID } from '../seed/demo-seed';
import { DomainError } from './booking-service';

export const ReviewDoorRequestInputSchema = z.object({
  action: z.enum(['approve', 'reject']),
  feePaid: z.number().nonnegative().optional(),
  reason: z.string().trim().max(300).optional(),
});
export type ReviewDoorRequestInput = z.infer<
  typeof ReviewDoorRequestInputSchema
>;

export interface DoorChamberInfo {
  doctor: Pick<
    Doctor,
    'id' | 'slug' | 'name' | 'degrees' | 'specialty' | 'bmdcNo' | 'isDemo' | 'phone'
  >;
  chamber: Chamber;
  session: Session | null;
  pendingCount: number;
  walkInRemaining: number;
}

export interface SubmitDoorRequestResult {
  doorRequest: DoorRequest;
  chamber: Chamber;
  session: Session;
}

export type ReviewDoorRequestResult =
  | {
      action: 'approve';
      doorRequest: DoorRequest;
      appointment: Appointment;
      patient: Patient;
      session: Session;
      chamber: Chamber;
      notification: Notification;
    }
  | {
      action: 'reject';
      doorRequest: DoorRequest;
    };

export interface ProcessRemindersResult {
  processedAt: string;
  date: string;
  sameDayQueued: number;
  followUpQueued: number;
  totalQueued: number;
  notifications: Notification[];
}

export interface ReminderOutboxResult {
  notifications: Notification[];
  summary: {
    total: number;
    sameDayReminders: number;
    followUpReminders: number;
  };
}

function formatYyyyMmDd(date: Date): string {
  return getDhakaTodayDate(date);
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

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

function generateTrackingToken(): string {
  return `TRK-${randomBytes(5).toString('hex').toUpperCase()}`;
}

function nextPatientNo(patients: Patient[], doctorId: string): string {
  let maxSeq = 0;
  for (const patient of patients) {
    if (patient.doctorId !== doctorId) continue;
    const match = /^PAT-(\d+)$/.exec(patient.patientNo);
    if (match?.[1]) {
      const seq = Number.parseInt(match[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `PAT-${String(maxSeq + 1).padStart(4, '0')}`;
}

function resolveOrCreatePatient(
  state: DatabaseState,
  params: {
    doctorId: string;
    name: string;
    age: number;
    gender?: Gender;
    phone: string;
    nowIso: string;
  },
): Patient {
  const normalizedName = params.name.trim().toLowerCase();
  const existing = state.patients.find(
    (p) =>
      p.doctorId === params.doctorId &&
      p.phone === params.phone &&
      p.name.trim().toLowerCase() === normalizedName,
  );
  if (existing) {
    existing.age = params.age;
    if (params.gender) {
      existing.gender = params.gender;
    }
    return existing;
  }

  const created = PatientSchema.parse({
    id: `pat-${randomUUID()}`,
    doctorId: params.doctorId,
    patientNo: nextPatientNo(state.patients, params.doctorId),
    name: params.name.trim(),
    age: params.age,
    gender: params.gender,
    phone: params.phone,
    lastVisitAt: null,
    noShowCount: 0,
    createdAt: params.nowIso,
  });
  state.patients.push(created);
  return created;
}

function slugifyChamberName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function findActiveChamberBySlug(
  chambers: Chamber[],
  doctorId: string,
  chamberSlug: string,
): Chamber | undefined {
  const normalized = chamberSlug.trim().toLowerCase();
  if (!normalized) {
    return undefined;
  }
  const activeChambers = chambers.filter(
    (c) => c.doctorId === doctorId && c.active,
  );
  return (
    activeChambers.find((c) => c.slug.toLowerCase() === normalized) ??
    activeChambers.find((c) => slugifyChamberName(c.name.en) === normalized)
  );
}

/**
 * Manages Door QR walk-in self-registration (`pending_door` without OTP or capacity lock)
 * and atomic assistant/doctor approval into `door_qr` serials for `'full'` chambers.
 */
export class DoorQrService {
  constructor(
    private readonly store: DataStore,
    private readonly smsAdapter: SmsAdapter,
    private readonly realtimeBus: RealtimeBus,
  ) {}

  async getDoorChamberInfo(
    chamberSlug: string,
    doctorId: string = DEMO_DOCTOR_ID,
    now: Date = new Date(),
  ): Promise<DoorChamberInfo> {
    const state = await this.store.read();
    const doctor = state.doctors.find(
      (d) => d.id === doctorId && d.status === 'active',
    );
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const chamber = findActiveChamberBySlug(
      state.chambers,
      doctor.id,
      chamberSlug,
    );
    if (!chamber) {
      throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
    }

    if (chamber.bookingMode !== 'full') {
      throw new DomainError(
        'DOOR_QR_NOT_SUPPORTED',
        'Door QR walk-in self-registration is only available for full-management personal chambers.',
        400,
      );
    }

    const todayStr = formatYyyyMmDd(now);
    const todaySessions = state.sessions
      .filter(
        (s) =>
          s.doctorId === doctor.id &&
          s.chamberId === chamber.id &&
          s.date === todayStr &&
          s.status !== 'cancelled' &&
          s.status !== 'ended',
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const session =
      todaySessions.find((s) => s.status === 'open') ??
      todaySessions[0] ??
      null;

    const pendingCount = session
      ? state.doorRequests.filter(
          (r) =>
            r.doctorId === doctor.id &&
            r.sessionId === session.id &&
            r.status === 'pending_door',
        ).length
      : 0;

    const walkInRemaining = session
      ? Math.max(
          0,
          Math.min(
            session.walkInCapacity - session.walkInBooked,
            session.capacity - session.booked,
          ),
        )
      : 0;

    return {
      doctor: {
        id: doctor.id,
        slug: doctor.slug,
        name: doctor.name,
        degrees: doctor.degrees,
        specialty: doctor.specialty,
        bmdcNo: doctor.bmdcNo,
        isDemo: doctor.isDemo,
        phone: doctor.phone,
      },
      chamber,
      session,
      pendingCount,
      walkInRemaining,
    };
  }

  async submitDoorRequest(
    chamberSlug: string,
    rawInput: unknown,
    doctorId: string = DEMO_DOCTOR_ID,
    now: Date = new Date(),
  ): Promise<SubmitDoorRequestResult> {
    const parsed = DoorRequestInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new DomainError(
        'VALIDATION_ERROR',
        firstIssue?.message ?? 'Invalid walk-in registration details.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;
    const todayStr = formatYyyyMmDd(now);
    const nowIso = now.toISOString();

    const result = await this.store.withTransaction((state) => {
      const doctor = state.doctors.find(
        (d) => d.id === doctorId && d.status === 'active',
      );
      if (!doctor) {
        throw new DomainError(
          'DOCTOR_NOT_FOUND',
          'Doctor profile not found.',
          404,
        );
      }

      const chamber = findActiveChamberBySlug(
        state.chambers,
        doctor.id,
        chamberSlug,
      );
      if (!chamber) {
        throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
      }

      if (chamber.bookingMode !== 'full') {
        throw new DomainError(
          'DOOR_QR_NOT_SUPPORTED',
          'Door QR walk-in self-registration is only available for full-management personal chambers.',
          400,
        );
      }

      let session: Session | undefined;
      if (input.sessionId) {
        session = state.sessions.find(
          (s) =>
            s.id === input.sessionId &&
            s.doctorId === doctor.id &&
            s.chamberId === chamber.id,
        );
        if (!session) {
          throw new DomainError(
            'SESSION_NOT_FOUND',
            'Session not found for this chamber.',
            404,
          );
        }
        if (session.date !== todayStr) {
          throw new DomainError(
            'SESSION_NOT_TODAY',
            'Door QR walk-in self-registration is only available for today’s sessions.',
            400,
          );
        }
      } else {
        const todaySessions = state.sessions
          .filter(
            (s) =>
              s.doctorId === doctor.id &&
              s.chamberId === chamber.id &&
              s.date === todayStr &&
              s.status !== 'cancelled' &&
              s.status !== 'ended',
          )
          .sort((a, b) => a.startTime.localeCompare(b.startTime));
        session =
          todaySessions.find((s) => s.status === 'open') ?? todaySessions[0];
      }

      if (!session) {
        throw new DomainError(
          'NO_OPEN_SESSION',
          'No open session is available for walk-in registration today.',
          409,
        );
      }

      if (session.status === 'cancelled' || session.status === 'ended') {
        throw new DomainError(
          'SESSION_NOT_OPEN',
          `Session is ${session.status} and cannot accept walk-in requests.`,
          409,
        );
      }

      // IMPORTANT: Do NOT increment walkInBooked, booked, or lastSerial until approved.
      const doorRequest = DoorRequestSchema.parse({
        id: `door-${randomUUID()}`,
        doctorId: doctor.id,
        chamberId: chamber.id,
        sessionId: session.id,
        patientName: input.patientName,
        age: input.age,
        gender: input.gender,
        phone: input.phone,
        visitType: input.visitType,
        chiefComplaint: input.chiefComplaint,
        privacyConsent: true,
        guardianConsent: input.guardianConsent,
        status: 'pending_door',
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      state.doorRequests.push(doorRequest);

      return { doorRequest, chamber, session };
    });

    this.realtimeBus.publish(doctorId, {
      type: 'queue.updated',
      sessionId: result.session.id,
      chamberId: result.chamber.id,
      payload: {
        doorRequestId: result.doorRequest.id,
        doorRequestStatus: 'pending_door',
      },
    });

    return result;
  }

  async listDoorRequests(
    actor: Actor | null,
    options?: { chamberId?: string; status?: DoorRequestStatus | 'all' },
  ): Promise<DoorRequest[]> {
    assertActor(actor);

    if (options?.chamberId) {
      assertChamberAccess(actor, options.chamberId);
    }

    const state = await this.store.read();
    const targetStatus = options?.status ?? 'pending_door';

    return state.doorRequests
      .filter((r) => {
        if (r.doctorId !== actor.doctorId) return false;
        if (
          actor.role === 'assistant' &&
          !actor.chamberIds.includes(r.chamberId)
        ) {
          return false;
        }
        if (options?.chamberId && r.chamberId !== options.chamberId) {
          return false;
        }
        if (targetStatus !== 'all' && r.status !== targetStatus) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async reviewDoorRequest(
    doorRequestId: string,
    rawInput: unknown,
    actor: Actor | null,
  ): Promise<ReviewDoorRequestResult> {
    assertActor(actor);

    const parsed = ReviewDoorRequestInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new DomainError(
        'VALIDATION_ERROR',
        firstIssue?.message ?? 'Invalid door request review action.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;
    const nowIso = new Date().toISOString();

    const txResult = await this.store.withTransaction((state) => {
      const doorRequest = state.doorRequests.find(
        (r) => r.id === doorRequestId && r.doctorId === actor.doctorId,
      );
      if (!doorRequest) {
        throw new DomainError(
          'DOOR_REQUEST_NOT_FOUND',
          'Walk-in door request not found.',
          404,
        );
      }

      assertChamberAccess(actor, doorRequest.chamberId);

      if (doorRequest.status !== 'pending_door') {
        throw new DomainError(
          'DOOR_REQUEST_ALREADY_REVIEWED',
          `Door request is already '${doorRequest.status}'.`,
          409,
        );
      }

      if (input.action === 'reject') {
        doorRequest.status = 'rejected';
        doorRequest.reviewedBy = actor.accountId;
        doorRequest.reviewedAt = nowIso;
        doorRequest.rejectionReason = input.reason;
        doorRequest.updatedAt = nowIso;

        state.auditLogs.push(
          AuditLogSchema.parse({
            id: `aud-${randomUUID()}`,
            doctorId: actor.doctorId,
            actorId: actor.accountId,
            actorRole: actor.role,
            action: 'door_request_rejected',
            targetType: 'door_request',
            targetId: doorRequest.id,
            metadata: {
              chamberId: doorRequest.chamberId,
              sessionId: doorRequest.sessionId,
              reason: input.reason,
            },
            at: nowIso,
          }),
        );

        return {
          action: 'reject' as const,
          doorRequest: structuredClone(doorRequest),
          chamberId: doorRequest.chamberId,
          sessionId: doorRequest.sessionId,
        };
      }

      // Approve path: convert atomically into a door_qr appointment consuming walkInCapacity
      const session = state.sessions.find(
        (s) => s.id === doorRequest.sessionId && s.doctorId === actor.doctorId,
      );
      if (!session) {
        throw new DomainError('SESSION_NOT_FOUND', 'Session not found.', 404);
      }
      if (session.status === 'cancelled' || session.status === 'ended') {
        throw new DomainError(
          'SESSION_NOT_OPEN',
          `Session is ${session.status} and cannot approve walk-in requests.`,
          409,
        );
      }

      const chamber = state.chambers.find(
        (c) =>
          c.id === doorRequest.chamberId &&
          c.doctorId === actor.doctorId &&
          c.active,
      );
      if (!chamber) {
        throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
      }
      if (chamber.bookingMode !== 'full') {
        throw new DomainError(
          'DOOR_QR_NOT_SUPPORTED',
          'Door QR walk-in approval is only allowed on full-management chambers.',
          400,
        );
      }

      if (session.walkInBooked >= session.walkInCapacity) {
        throw new DomainError(
          'WALKIN_QUOTA_FULL',
          'Walk-in quota for this session is full.',
          409,
        );
      }
      if (session.booked >= session.capacity) {
        throw new DomainError(
          'SESSION_FULL',
          'All serial slots for this session are full.',
          409,
        );
      }

      const patient = resolveOrCreatePatient(state, {
        doctorId: actor.doctorId,
        name: doorRequest.patientName,
        age: doorRequest.age,
        gender: doorRequest.gender,
        phone: doorRequest.phone,
        nowIso,
      });

      const feeSuggestion = suggestVisitFee(
        chamber,
        patient.lastVisitAt,
        doorRequest.visitType,
      );
      const feePaid = input.feePaid ?? 0;

      session.lastSerial += 1;
      session.walkInBooked += 1;
      session.booked += 1;
      const serial = session.lastSerial;

      const appointment = AppointmentSchema.parse({
        id: `apt-${randomUUID()}`,
        doctorId: actor.doctorId,
        chamberId: chamber.id,
        sessionId: session.id,
        patientId: patient.id,
        serial,
        queueOrder: serial * 100,
        trackingToken: generateTrackingToken(),
        source: 'door_qr',
        visitType: feeSuggestion.visitType as VisitType,
        status: 'arrived',
        patientSnapshot: {
          name: patient.name,
          age: patient.age,
          gender: patient.gender,
          phone: patient.phone,
        },
        chiefComplaint: doorRequest.chiefComplaint,
        feeExpected: feeSuggestion.suggestedFee,
        feePaid,
        privacyConsent: true,
        guardianConsent: doorRequest.guardianConsent,
        approvalStatus: 'approved',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      state.appointments.push(appointment);

      if (feePaid > 0) {
        const payment = PaymentSchema.parse({
          id: `pay-${randomUUID()}`,
          doctorId: actor.doctorId,
          chamberId: chamber.id,
          sessionId: session.id,
          appointmentId: appointment.id,
          amount: feePaid,
          visitType: feeSuggestion.visitType,
          discountAmount: Math.max(0, feeSuggestion.suggestedFee - feePaid),
          receivedBy: actor.accountId,
          createdAt: nowIso,
        });
        state.payments.push(payment);
        session.expectedCash = (session.expectedCash ?? 0) + feePaid;
      }

      doorRequest.status = 'approved';
      doorRequest.appointmentId = appointment.id;
      doorRequest.reviewedBy = actor.accountId;
      doorRequest.reviewedAt = nowIso;
      doorRequest.updatedAt = nowIso;

      const notification = this.smsAdapter.queueSmsInState(state, {
        doctorId: actor.doctorId,
        appointmentId: appointment.id,
        recipientPhone: patient.phone,
        template: 'door_qr_approved',
        message: `Walk-in Serial #${appointment.serial} approved at ${chamber.name.en} on ${session.date}. Track: /booking/${appointment.trackingToken}`,
      });

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'door_request_approved',
          targetType: 'door_request',
          targetId: doorRequest.id,
          metadata: {
            chamberId: chamber.id,
            sessionId: session.id,
            appointmentId: appointment.id,
            serial: appointment.serial,
          },
          at: nowIso,
        }),
      );

      return {
        action: 'approve' as const,
        doorRequest: structuredClone(doorRequest),
        appointment,
        patient,
        session: structuredClone(session),
        chamber,
        notification,
      };
    });

    if (txResult.action === 'reject') {
      this.realtimeBus.publish(actor.doctorId, {
        type: 'queue.updated',
        sessionId: txResult.sessionId,
        chamberId: txResult.chamberId,
        payload: {
          doorRequestId: txResult.doorRequest.id,
          doorRequestStatus: 'rejected',
        },
      });
      return {
        action: 'reject',
        doorRequest: txResult.doorRequest,
      };
    }

    this.realtimeBus.publish(actor.doctorId, {
      type: 'queue.updated',
      sessionId: txResult.session.id,
      chamberId: txResult.chamber.id,
      payload: {
        appointmentId: txResult.appointment.id,
        doorRequestId: txResult.doorRequest.id,
        serial: txResult.appointment.serial,
        source: 'door_qr',
        booked: txResult.session.booked,
        onlineBooked: txResult.session.onlineBooked,
        walkInBooked: txResult.session.walkInBooked,
        lastSerial: txResult.session.lastSerial,
      },
    });

    return txResult;
  }
}

/**
 * Idempotently queues same-day appointment reminders and upcoming follow-up reminders
 * and exposes tenant/chamber-scoped SMS outbox inspection.
 */
export class ReminderService {
  constructor(
    private readonly store: DataStore,
    private readonly smsAdapter: SmsAdapter,
  ) {}

  async processDue(
    actorOrDoctorId: string | Actor,
    now: Date = new Date(),
  ): Promise<ProcessRemindersResult> {
    const actor =
      typeof actorOrDoctorId === 'string' ? null : actorOrDoctorId;
    const doctorId =
      typeof actorOrDoctorId === 'string'
        ? actorOrDoctorId
        : actorOrDoctorId.doctorId;
    const allowedChamberIds =
      actor && actor.role === 'assistant' ? new Set(actor.chamberIds) : null;

    const nowIso = now.toISOString();
    const todayStr = formatYyyyMmDd(now);
    const tomorrowStr = formatYyyyMmDd(addDays(now, 1));

    return this.store.withTransaction((state) => {
      const doctor = state.doctors.find(
        (d) => d.id === doctorId && d.status === 'active',
      );
      if (!doctor) {
        throw new DomainError(
          'DOCTOR_NOT_FOUND',
          'Doctor profile not found.',
          404,
        );
      }

      const chamberMap = new Map(
        state.chambers
          .filter((c) => c.doctorId === doctorId)
          .map((c) => [c.id, c]),
      );
      const sessionMap = new Map(
        state.sessions
          .filter((s) => s.doctorId === doctorId)
          .map((s) => [s.id, s]),
      );
      const patientMap = new Map(
        state.patients
          .filter((p) => p.doctorId === doctorId)
          .map((p) => [p.id, p]),
      );

      const created: Notification[] = [];
      let sameDayQueued = 0;
      let followUpQueued = 0;

      // 1. Same-day appointment reminders for active today appointments (booked / arrived)
      for (const apt of state.appointments) {
        if (apt.doctorId !== doctorId) continue;
        if (apt.status !== 'booked' && apt.status !== 'arrived') continue;
        if (allowedChamberIds && !allowedChamberIds.has(apt.chamberId)) {
          continue;
        }

        const session = sessionMap.get(apt.sessionId);
        if (
          !session ||
          session.date !== todayStr ||
          session.status === 'cancelled' ||
          session.status === 'ended'
        ) {
          continue;
        }

        const alreadyQueued = state.notifications.some(
          (n) =>
            n.doctorId === doctorId &&
            n.appointmentId === apt.id &&
            n.template === 'same_day_reminder',
        );
        if (alreadyQueued) continue;

        const chamber = chamberMap.get(apt.chamberId);
        const notification = this.smsAdapter.queueSmsInState(state, {
          doctorId,
          appointmentId: apt.id,
          recipientPhone: apt.patientSnapshot.phone,
          template: 'same_day_reminder',
          message: `Reminder: Serial #${apt.serial} at ${chamber?.name.en ?? 'the chamber'} today (${session.startTime}–${session.endTime}). Track: /booking/${apt.trackingToken}`,
          sendAt: nowIso,
        });
        created.push(notification);
        sameDayQueued += 1;
      }

      // 2. Follow-up reminders for completed visits with followUpDate due today or tomorrow (within 1 day)
      for (const visit of state.visits) {
        if (visit.doctorId !== doctorId) continue;
        if (allowedChamberIds && !allowedChamberIds.has(visit.chamberId)) {
          continue;
        }
        if (
          !visit.followUpDate ||
          (visit.followUpDate !== todayStr &&
            visit.followUpDate !== tomorrowStr)
        ) {
          continue;
        }

        const patient = patientMap.get(visit.patientId);
        if (!patient || !patient.phone) continue;

        const alreadyQueued = state.notifications.some(
          (n) =>
            n.doctorId === doctorId &&
            n.template === 'follow_up_reminder' &&
            (n.appointmentId === visit.appointmentId ||
              n.appointmentId === visit.id),
        );
        if (alreadyQueued) continue;

        const chamber = chamberMap.get(visit.chamberId);
        const dueLabel =
          visit.followUpDate === todayStr
            ? `today (${visit.followUpDate})`
            : `tomorrow (${visit.followUpDate})`;

        const notification = this.smsAdapter.queueSmsInState(state, {
          doctorId,
          appointmentId: visit.appointmentId,
          recipientPhone: patient.phone,
          template: 'follow_up_reminder',
          message: `Follow-up reminder from ${doctor.name.en}: ${patient.name}, your follow-up at ${chamber?.name.en ?? 'the chamber'} is due ${dueLabel}. Book online at /book`,
          sendAt: nowIso,
        });
        created.push(notification);
        followUpQueued += 1;
      }

      if (actor && created.length > 0) {
        state.auditLogs.push(
          AuditLogSchema.parse({
            id: `aud-${randomUUID()}`,
            doctorId,
            actorId: actor.accountId,
            actorRole: actor.role,
            action: 'reminders_processed',
            targetType: 'notification',
            targetId: todayStr,
            metadata: {
              sameDayQueued,
              followUpQueued,
              totalQueued: created.length,
            },
            at: nowIso,
          }),
        );
      }

      return {
        processedAt: nowIso,
        date: todayStr,
        sameDayQueued,
        followUpQueued,
        totalQueued: created.length,
        notifications: created,
      };
    });
  }

  async getOutbox(
    actor: Actor | null,
    limit = 50,
  ): Promise<ReminderOutboxResult> {
    assertActor(actor);

    const state = await this.store.read();
    const allowedChamberIds =
      actor.role === 'assistant' ? new Set(actor.chamberIds) : null;

    let visibleNotifications = state.notifications.filter(
      (n) =>
        n.doctorId === actor.doctorId &&
        n.channel !== 'email' &&
        n.template !== 'otp_verification',
    );

    if (allowedChamberIds) {
      const aptChamberMap = new Map<string, string>();
      for (const apt of state.appointments) {
        if (apt.doctorId === actor.doctorId) {
          aptChamberMap.set(apt.id, apt.chamberId);
        }
      }

      const visitChamberMap = new Map<string, string>();
      for (const visit of state.visits) {
        if (visit.doctorId === actor.doctorId) {
          visitChamberMap.set(visit.id, visit.chamberId);
          visitChamberMap.set(visit.appointmentId, visit.chamberId);
        }
      }

      visibleNotifications = visibleNotifications.filter((n) => {
        if (!n.appointmentId) return false;
        const chamberId =
          aptChamberMap.get(n.appointmentId) ??
          visitChamberMap.get(n.appointmentId);
        return Boolean(chamberId && allowedChamberIds.has(chamberId));
      });
    }

    const sorted = [...visibleNotifications].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );

    const sameDayReminders = sorted.filter(
      (n) => n.template === 'same_day_reminder',
    ).length;
    const followUpReminders = sorted.filter(
      (n) => n.template === 'follow_up_reminder',
    ).length;

    return {
      notifications: sorted.slice(0, limit),
      summary: {
        total: sorted.length,
        sameDayReminders,
        followUpReminders,
      },
    };
  }
}

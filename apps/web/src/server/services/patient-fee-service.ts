import { randomUUID } from 'node:crypto';
import {
  AuditLogSchema,
  BD_PHONE_REGEX,
  DATE_YYYYMMDD_REGEX,
  GenderSchema,
  PatientSchema,
  PaymentSchema,
  VisitSchema,
  VisitTypeSchema,
  getDhakaTodayDate,
  suggestVisitFee,
  type Patient,
} from '@mychamber/shared';
import { z } from 'zod';
import type {
  Actor,
  DataStore,
  RealtimeBus,
} from '../adapters/types';
import { DomainError } from './booking-service';

export const CreateFamilyMemberInputSchema = z.object({
  name: z.string().trim().min(2).max(100),
  age: z.number().int().min(0).max(120),
  gender: GenderSchema.optional(),
  phone: z
    .string()
    .regex(BD_PHONE_REGEX, 'Enter a valid 11-digit Bangladeshi mobile number'),
});
export type CreateFamilyMemberInput = z.infer<
  typeof CreateFamilyMemberInputSchema
>;

export const RecordPaymentInputSchema = z.object({
  appointmentId: z.string().min(1),
  amount: z.number().nonnegative(),
  visitType: VisitTypeSchema.optional(),
  discountAmount: z.number().nonnegative().default(0),
  discountReason: z.string().trim().max(200).optional(),
});
export type RecordPaymentInput = z.input<typeof RecordPaymentInputSchema>;

export const AddVisitNoteInputSchema = z.object({
  appointmentId: z.string().min(1),
  visitType: VisitTypeSchema.optional(),
  doctorNote: z.string().trim().max(2000).optional(),
  prescriptionPath: z.string().trim().max(500).optional(),
  followUpDate: z.string().regex(DATE_YYYYMMDD_REGEX).optional(),
});
export type AddVisitNoteInput = z.infer<typeof AddVisitNoteInputSchema>;

function assertActor(actor: Actor | null): asserts actor is Actor {
  if (!actor) {
    throw new DomainError('UNAUTHORIZED', 'Authentication is required.', 401);
  }
}

function assertChamberAccess(actor: Actor, chamberId: string): void {
  if (actor.role === 'assistant' && !actor.chamberIds.includes(chamberId)) {
    throw new DomainError(
      'FORBIDDEN_CHAMBER',
      'You do not have permission to access this chamber.',
      403,
    );
  }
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

/**
 * Manages multi-member family patient lookup, fee suggestions, payment collection,
 * assistant-scoped daily cash summaries, and clinical visit notes.
 */
export class PatientFeeService {
  constructor(
    private readonly store: DataStore,
    private readonly realtimeBus: RealtimeBus,
  ) {}

  async searchByPhoneOrNo(
    doctorId: string,
    query: string,
    actor?: Actor | null,
  ) {
    const state = await this.store.read();
    const doctor = state.doctors.find((d) => d.id === doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const canViewNotes =
      Boolean(actor) &&
      (actor!.role !== 'assistant' ||
        doctor.assistantPermissions.canViewPrivateNotes);

    const canViewReports =
      Boolean(actor) &&
      (actor!.role !== 'assistant' ||
        doctor.assistantPermissions.canViewReports);

    const nowMs = Date.now();
    const appointmentChamberMap = new Map(
      state.appointments
        .filter((a) => a.doctorId === doctorId)
        .map((a) => [a.id, a.chamberId]),
    );

    const trimmed = query.trim().toLowerCase();
    const matchedPatients = state.patients
      .filter((p) => {
        if (p.doctorId !== doctorId) return false;
        if (!trimmed) return true;
        return (
          p.phone.toLowerCase().includes(trimmed) ||
          p.patientNo.toLowerCase().includes(trimmed) ||
          p.name.toLowerCase().includes(trimmed)
        );
      })
      .sort((a, b) => a.patientNo.localeCompare(b.patientNo));

    const activeChambers = state.chambers.filter(
      (c) => c.doctorId === doctorId && c.active,
    );

    return matchedPatients.map((patient) => {
      const visits = state.visits
        .filter((v) => v.doctorId === doctorId && v.patientId === patient.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((v) =>
          canViewNotes
            ? v
            : {
                ...v,
                doctorNote: undefined,
              },
        );

      const appointments = state.appointments
        .filter((a) => a.doctorId === doctorId && a.patientId === patient.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 10);

      const reports = canViewReports
        ? state.reports
            .filter((r) => {
              if (r.doctorId !== doctorId || r.patientId !== patient.id) {
                return false;
              }
              if (nowMs > Date.parse(r.deleteAfter)) {
                return false;
              }
              if (actor?.role === 'assistant') {
                const chamberId = appointmentChamberMap.get(r.appointmentId);
                return Boolean(
                  chamberId && actor.chamberIds.includes(chamberId),
                );
              }
              return true;
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [];

      const feeSuggestions = Object.fromEntries(
        activeChambers.map((chamber) => [
          chamber.id,
          {
            followUp: suggestVisitFee(chamber, patient.lastVisitAt, 'follow_up'),
            report: suggestVisitFee(chamber, patient.lastVisitAt, 'report'),
            newVisit: suggestVisitFee(chamber, patient.lastVisitAt, 'new'),
          },
        ]),
      );

      return {
        ...patient,
        visits,
        appointments,
        reports,
        feeSuggestions,
      };
    });
  }

  async createFamilyMember(
    actor: Actor | null,
    rawInput: CreateFamilyMemberInput,
  ) {
    assertActor(actor);

    const parsed = CreateFamilyMemberInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid patient details.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;

    return this.store.withTransaction((state) => {
      const doctor = state.doctors.find((d) => d.id === actor.doctorId);
      if (!doctor) {
        throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
      }

      const normalizedName = input.name.trim().toLowerCase();
      const duplicate = state.patients.find(
        (p) =>
          p.doctorId === actor.doctorId &&
          p.phone === input.phone &&
          p.name.trim().toLowerCase() === normalizedName,
      );
      if (duplicate) {
        throw new DomainError(
          'PATIENT_ALREADY_EXISTS',
          'A family member with this name and phone number is already registered.',
          409,
        );
      }

      const nowIso = new Date().toISOString();
      const patient = PatientSchema.parse({
        id: `pat-${randomUUID()}`,
        doctorId: actor.doctorId,
        patientNo: nextPatientNo(state.patients, actor.doctorId),
        name: input.name,
        age: input.age,
        gender: input.gender,
        phone: input.phone,
        lastVisitAt: null,
        noShowCount: 0,
        createdAt: nowIso,
      });
      state.patients.push(patient);

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'patient_created',
          targetType: 'patient',
          targetId: patient.id,
          metadata: { patientNo: patient.patientNo, phone: patient.phone },
          at: nowIso,
        }),
      );

      return patient;
    });
  }

  async recordPayment(actor: Actor | null, rawInput: RecordPaymentInput) {
    assertActor(actor);

    const parsed = RecordPaymentInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid payment details.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;

    const result = await this.store.withTransaction((state) => {
      const appointment = state.appointments.find(
        (a) => a.id === input.appointmentId && a.doctorId === actor.doctorId,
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
      if (!session) {
        throw new DomainError('SESSION_NOT_FOUND', 'Session not found.', 404);
      }
      if (session.status === 'ended' || session.status === 'cancelled') {
        throw new DomainError(
          'SESSION_LOCKED',
          `Cannot record payment on a ${session.status} session.`,
          409,
        );
      }

      const nowIso = new Date().toISOString();
      const visitType = input.visitType ?? appointment.visitType;

      const payment = PaymentSchema.parse({
        id: `pay-${randomUUID()}`,
        doctorId: actor.doctorId,
        chamberId: appointment.chamberId,
        sessionId: session.id,
        appointmentId: appointment.id,
        amount: input.amount,
        visitType,
        discountAmount: input.discountAmount,
        discountReason: input.discountReason,
        receivedBy: actor.accountId,
        createdAt: nowIso,
      });
      state.payments.push(payment);

      appointment.feePaid += input.amount;
      appointment.visitType = visitType;
      appointment.updatedAt = nowIso;

      session.expectedCash = (session.expectedCash ?? 0) + input.amount;

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'payment_recorded',
          targetType: 'payment',
          targetId: payment.id,
          metadata: {
            appointmentId: appointment.id,
            sessionId: session.id,
            amount: payment.amount,
            discountAmount: payment.discountAmount,
          },
          at: nowIso,
        }),
      );

      return { payment, appointment, session };
    });

    this.realtimeBus.publish(actor.doctorId, {
      type: 'session.updated',
      sessionId: result.session.id,
      chamberId: result.session.chamberId,
      payload: {
        appointmentId: result.appointment.id,
        feePaid: result.appointment.feePaid,
        expectedCash: result.session.expectedCash,
      },
    });

    return result;
  }

  async getDailyCashSummary(
    actor: Actor | null,
    date: string = getDhakaTodayDate(),
    chamberId?: string,
  ) {
    assertActor(actor);

    if (!DATE_YYYYMMDD_REGEX.test(date)) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Date must be formatted as YYYY-MM-DD.',
        400,
      );
    }

    const state = await this.store.read();
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    if (actor.role === 'assistant' && !doctor.assistantPermissions.canViewCash) {
      throw new DomainError(
        'FORBIDDEN_CASH_ACCESS',
        'You do not have permission to view cash summaries.',
        403,
      );
    }

    if (chamberId) {
      const chamber = state.chambers.find(
        (c) => c.id === chamberId && c.doctorId === actor.doctorId,
      );
      if (!chamber) {
        throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
      }
      assertChamberAccess(actor, chamberId);
    }

    const permittedChambers = state.chambers.filter(
      (c) =>
        c.doctorId === actor.doctorId &&
        (!chamberId || c.id === chamberId) &&
        (actor.role !== 'assistant' || actor.chamberIds.includes(c.id)),
    );
    const permittedChamberIds = new Set(permittedChambers.map((c) => c.id));

    const sessionMap = new Map(
      state.sessions
        .filter((s) => s.doctorId === actor.doctorId)
        .map((s) => [s.id, s]),
    );
    const appointmentMap = new Map(
      state.appointments
        .filter((a) => a.doctorId === actor.doctorId)
        .map((a) => [a.id, a]),
    );

    const matchingPayments = state.payments
      .filter((p) => {
        if (p.doctorId !== actor.doctorId) return false;
        if (!permittedChamberIds.has(p.chamberId)) return false;
        const linkedSession = sessionMap.get(p.sessionId);
        const paymentDate = linkedSession?.date ?? p.createdAt.slice(0, 10);
        return paymentDate === date;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const totalCollected = matchingPayments.reduce(
      (sum, p) => sum + p.amount,
      0,
    );
    const totalDiscount = matchingPayments.reduce(
      (sum, p) => sum + p.discountAmount,
      0,
    );

    const sessionIdsForDate = new Set(
      state.sessions
        .filter(
          (s) =>
            s.doctorId === actor.doctorId &&
            permittedChamberIds.has(s.chamberId) &&
            s.date === date,
        )
        .map((s) => s.id),
    );

    const freeAppointmentIdsByChamber = new Map<string, Set<string>>();
    const addFreeApt = (cId: string, aptId: string) => {
      let set = freeAppointmentIdsByChamber.get(cId);
      if (!set) {
        set = new Set<string>();
        freeAppointmentIdsByChamber.set(cId, set);
      }
      set.add(aptId);
    };

    for (const payment of matchingPayments) {
      if (payment.amount === 0) {
        addFreeApt(payment.chamberId, payment.appointmentId);
      }
    }
    for (const apt of state.appointments) {
      if (
        apt.doctorId === actor.doctorId &&
        permittedChamberIds.has(apt.chamberId) &&
        sessionIdsForDate.has(apt.sessionId) &&
        apt.status !== 'cancelled' &&
        apt.status !== 'no_show' &&
        apt.feeExpected === 0 &&
        apt.feePaid === 0
      ) {
        addFreeApt(apt.chamberId, apt.id);
      }
    }

    const freeVisitsCount = Array.from(
      freeAppointmentIdsByChamber.values(),
    ).reduce((sum, set) => sum + set.size, 0);

    const byChamber = permittedChambers.map((chamber) => {
      const chamberPayments = matchingPayments.filter(
        (p) => p.chamberId === chamber.id,
      );
      const chamberSessions = state.sessions.filter(
        (s) =>
          s.doctorId === actor.doctorId &&
          s.chamberId === chamber.id &&
          s.date === date,
      );

      return {
        chamberId: chamber.id,
        chamberName: chamber.name,
        collected: chamberPayments.reduce((sum, p) => sum + p.amount, 0),
        discount: chamberPayments.reduce((sum, p) => sum + p.discountAmount, 0),
        paymentCount: chamberPayments.length,
        freeVisitsCount: freeAppointmentIdsByChamber.get(chamber.id)?.size ?? 0,
        sessions: chamberSessions.map((s) => ({
          sessionId: s.id,
          status: s.status,
          startTime: s.startTime,
          endTime: s.endTime,
          expectedCash: s.expectedCash ?? 0,
          countedCash: s.countedCash ?? null,
          cashVariance: s.cashVariance ?? null,
        })),
      };
    });

    return {
      date,
      totalCollected,
      totalDiscount,
      paymentCount: matchingPayments.length,
      freeVisitsCount,
      byChamber,
      payments: matchingPayments.map((p) => {
        const apt = appointmentMap.get(p.appointmentId);
        return {
          ...p,
          serial: apt?.serial ?? null,
          patientName: apt?.patientSnapshot.name ?? null,
        };
      }),
    };
  }

  async addVisitNote(actor: Actor | null, rawInput: AddVisitNoteInput) {
    assertActor(actor);

    const parsed = AddVisitNoteInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid visit note details.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;

    return this.store.withTransaction((state) => {
      const doctor = state.doctors.find((d) => d.id === actor.doctorId);
      if (!doctor) {
        throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
      }

      const appointment = state.appointments.find(
        (a) => a.id === input.appointmentId && a.doctorId === actor.doctorId,
      );
      if (!appointment) {
        throw new DomainError(
          'APPOINTMENT_NOT_FOUND',
          'Appointment not found.',
          404,
        );
      }
      assertChamberAccess(actor, appointment.chamberId);

      if (actor.role === 'assistant') {
        if (
          input.doctorNote !== undefined &&
          !doctor.assistantPermissions.canViewPrivateNotes
        ) {
          throw new DomainError(
            'FORBIDDEN_NOTES_ACCESS',
            'You do not have permission to edit private doctor visit notes.',
            403,
          );
        }
        if (
          input.prescriptionPath !== undefined &&
          !doctor.assistantPermissions.canCapturePrescription
        ) {
          throw new DomainError(
            'FORBIDDEN_PRESCRIPTION_CAPTURE',
            'You do not have permission to attach prescription captures.',
            403,
          );
        }
      }

      const nowIso = new Date().toISOString();
      const existing = state.visits.find(
        (v) =>
          v.doctorId === actor.doctorId && v.appointmentId === appointment.id,
      );

      let visit;
      if (existing) {
        if (input.visitType !== undefined) existing.visitType = input.visitType;
        if (input.doctorNote !== undefined) existing.doctorNote = input.doctorNote;
        if (input.prescriptionPath !== undefined) {
          existing.prescriptionPath = input.prescriptionPath;
        }
        if (input.followUpDate !== undefined) {
          existing.followUpDate = input.followUpDate;
        }
        visit = existing;
      } else {
        visit = VisitSchema.parse({
          id: `vis-${randomUUID()}`,
          doctorId: actor.doctorId,
          chamberId: appointment.chamberId,
          patientId: appointment.patientId,
          appointmentId: appointment.id,
          visitType: input.visitType ?? appointment.visitType,
          doctorNote: input.doctorNote,
          prescriptionPath: input.prescriptionPath,
          followUpDate: input.followUpDate,
          createdAt: nowIso,
        });
        state.visits.push(visit);
      }

      if (input.followUpDate) {
        appointment.followUpDate = input.followUpDate;
        appointment.updatedAt = nowIso;
      }

      const patient = state.patients.find(
        (p) => p.id === appointment.patientId && p.doctorId === actor.doctorId,
      );
      if (patient && !patient.lastVisitAt) {
        patient.lastVisitAt = nowIso;
      }

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'visit_note_saved',
          targetType: 'visit',
          targetId: visit.id,
          metadata: { appointmentId: appointment.id },
          at: nowIso,
        }),
      );

      return { visit, appointment };
    });
  }
}

import { randomBytes, randomUUID } from 'node:crypto';
import {
  AppointmentSchema,
  AuditLogSchema,
  BD_PHONE_REGEX,
  OnlineBookingInputSchema,
  PanelBookingInputSchema,
  PatientSchema,
  PaymentSchema,
  canTransitionStatus,
  suggestVisitFee,
  type Appointment,
  type Chamber,
  type Gender,
  type Notification,
  type OnlineBookingInput,
  type PanelBookingInput,
  type Patient,
  type Session,
  type VisitType,
} from '@mychamber/shared';
import { DemoAuthAdapter } from '../adapters/auth-adapter';
import { LocalJsonStore } from '../adapters/local-json-store';
import { SseRealtimeBus } from '../adapters/realtime-bus';
import { MockSmsAdapter } from '../adapters/sms-adapter';
import type {
  Actor,
  AuthAdapter,
  DataStore,
  DatabaseState,
  EmailAdapter,
  OtpSendResult,
  RealtimeBus,
  SendEmailInput,
  SmsAdapter,
} from '../adapters/types';
import { DEMO_DOCTOR_ID } from '../seed/demo-seed';

export class DomainError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    status = 400,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface BookingResult {
  appointment: Appointment;
  patient: Patient;
  session: Session;
  chamber: Chamber;
  notification: Notification;
}

export interface CancelBookingResult {
  appointment: Appointment;
  session: Session;
  notification: Notification;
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

function generateTrackingToken(): string {
  return `TRK-${randomBytes(5).toString('hex').toUpperCase()}`;
}

interface ResolvePatientParams {
  doctorId: string;
  patientId?: string;
  name: string;
  age: number;
  gender?: Gender;
  phone: string;
  email?: string;
  nowIso: string;
}

function resolveOrCreatePatient(
  state: DatabaseState,
  params: ResolvePatientParams,
): Patient {
  if (params.patientId) {
    const byId = state.patients.find(
      (p) => p.id === params.patientId && p.doctorId === params.doctorId,
    );
    if (!byId) {
      throw new DomainError('PATIENT_NOT_FOUND', 'Patient record not found.', 404);
    }
    return byId;
  }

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
    if (params.email) {
      existing.email = params.email;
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
    ...(params.email ? { email: params.email } : {}),
    lastVisitAt: null,
    noShowCount: 0,
    createdAt: params.nowIso,
  });
  state.patients.push(created);
  return created;
}

function assertSessionOpen(session: Session | undefined): asserts session is Session {
  if (!session) {
    throw new DomainError('SESSION_NOT_FOUND', 'Session not found.', 404);
  }
  if (session.status === 'cancelled' || session.status === 'ended') {
    throw new DomainError(
      'SESSION_NOT_OPEN',
      `Session is ${session.status} and cannot accept bookings.`,
      409,
    );
  }
}

function assertChamberActive(chamber: Chamber | undefined): asserts chamber is Chamber {
  if (!chamber || !chamber.active) {
    throw new DomainError('CHAMBER_NOT_FOUND', 'Chamber not found.', 404);
  }
}

/**
 * Coordinates OTP requests, atomic online and panel serial bookings, and token cancellations.
 */
export class BookingService {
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

  async requestOtp(
    phone: string,
    doctorId: string = DEMO_DOCTOR_ID,
  ): Promise<OtpSendResult> {
    const trimmedPhone = phone.trim();
    if (!BD_PHONE_REGEX.test(trimmedPhone)) {
      throw new DomainError(
        'INVALID_PHONE',
        'Enter a valid 11-digit Bangladeshi mobile number.',
        400,
      );
    }

    const state = await this.store.read();
    const doctor = state.doctors.find(
      (d) => d.id === doctorId && d.status === 'active',
    );
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    return this.smsAdapter.sendOtp(doctor.id, trimmedPhone);
  }

  async createOnlineBooking(
    rawInput: OnlineBookingInput,
    doctorId: string = DEMO_DOCTOR_ID,
  ): Promise<BookingResult> {
    const parsed = OnlineBookingInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new DomainError(
        'VALIDATION_ERROR',
        firstIssue?.message ?? 'Invalid booking details.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;

    const result = await this.store.withTransaction((state) => {
      const doctor = state.doctors.find(
        (d) => d.id === doctorId && d.status === 'active',
      );
      if (!doctor) {
        throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
      }

      if (input.idempotencyKey) {
        const existingAppointment = state.appointments.find(
          (a) =>
            a.doctorId === doctor.id &&
            a.sessionId === input.sessionId &&
            a.idempotencyKey === input.idempotencyKey,
        );
        if (existingAppointment) {
          const existingPatient = state.patients.find(
            (p) =>
              p.id === existingAppointment.patientId && p.doctorId === doctor.id,
          );
          const existingSession = state.sessions.find(
            (s) =>
              s.id === existingAppointment.sessionId && s.doctorId === doctor.id,
          );
          const existingChamber = state.chambers.find(
            (c) =>
              c.id === existingAppointment.chamberId && c.doctorId === doctor.id,
          );
          if (existingPatient && existingSession && existingChamber) {
            const existingNotification =
              state.notifications.find(
                (n) =>
                  n.doctorId === doctor.id &&
                  n.appointmentId === existingAppointment.id,
              ) ??
              this.smsAdapter.queueSmsInState(state, {
                doctorId: doctor.id,
                appointmentId: existingAppointment.id,
                recipientPhone: existingAppointment.patientSnapshot.phone,
                template: 'booking_confirmed',
                message: `Serial #${existingAppointment.serial} confirmed at ${existingChamber.name.en} on ${existingSession.date}. Track: /booking/${existingAppointment.trackingToken}`,
              });
            return {
              ok: true as const,
              isDuplicate: true as const,
              appointment: existingAppointment,
              patient: existingPatient,
              session: existingSession,
              chamber: existingChamber,
              notification: existingNotification,
            };
          }
        }
      }

      const session = state.sessions.find(
        (s) => s.id === input.sessionId && s.doctorId === doctor.id,
      );
      assertSessionOpen(session);

      const chamber = state.chambers.find(
        (c) => c.id === session.chamberId && c.doctorId === doctor.id,
      );
      assertChamberActive(chamber);

      if (chamber.bookingMode === 'info_only') {
        throw new DomainError(
          'BOOKING_NOT_ALLOWED_INFO_ONLY',
          'This chamber is info-only and does not accept online bookings.',
          400,
        );
      }

      if (!input.otpCode) {
        throw new DomainError(
          'OTP_REQUIRED',
          'OTP verification code is required for online booking.',
          400,
        );
      }

      const otpValid = this.smsAdapter.verifyOtpInState(
        state,
        doctor.id,
        input.phone,
        input.otpCode,
      );
      if (!otpValid) {
        // Return plain error payload instead of throwing inside withTransaction so the
        // incremented OTP failed-attempt counter is persisted and structuredClone preserves metadata.
        return {
          ok: false as const,
          errorCode: 'INVALID_OTP' as const,
          errorMessage: 'Invalid or expired OTP verification code.',
          errorStatus: 401 as const,
        };
      }

      if (session.onlineBooked >= session.onlineCapacity) {
        throw new DomainError(
          'ONLINE_QUOTA_FULL',
          'Online booking quota for this session is full.',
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

      const nowIso = new Date().toISOString();
      const normalizedEmail = input.email?.trim()
        ? input.email.trim().toLowerCase()
        : undefined;
      const patient = resolveOrCreatePatient(state, {
        doctorId: doctor.id,
        name: input.patientName,
        age: input.age,
        gender: input.gender,
        phone: input.phone,
        email: normalizedEmail,
        nowIso,
      });

      const feeSuggestion = suggestVisitFee(
        chamber,
        patient.lastVisitAt,
        input.visitType,
      );

      session.lastSerial += 1;
      session.onlineBooked += 1;
      session.booked += 1;
      const serial = session.lastSerial;

      const appointment = AppointmentSchema.parse({
        id: `apt-${randomUUID()}`,
        doctorId: doctor.id,
        chamberId: chamber.id,
        sessionId: session.id,
        patientId: patient.id,
        serial,
        queueOrder: serial * 100,
        trackingToken: generateTrackingToken(),
        idempotencyKey: input.idempotencyKey,
        source: 'online',
        visitType: feeSuggestion.visitType,
        status: 'booked',
        patientSnapshot: {
          name: patient.name,
          age: patient.age,
          gender: patient.gender,
          phone: patient.phone,
          ...(normalizedEmail ? { email: normalizedEmail } : {}),
        },
        chiefComplaint: input.chiefComplaint,
        feeExpected: feeSuggestion.suggestedFee,
        feePaid: 0,
        privacyConsent: true,
        guardianConsent: input.guardianConsent,
        approvalStatus: 'approved',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      state.appointments.push(appointment);

      const notification = this.smsAdapter.queueSmsInState(state, {
        doctorId: doctor.id,
        appointmentId: appointment.id,
        recipientPhone: patient.phone,
        template: 'booking_confirmed',
        message: `Serial #${appointment.serial} confirmed at ${chamber.name.en} on ${session.date} (${session.startTime}). Track: /booking/${appointment.trackingToken}`,
      });

      const pendingEmails: SendEmailInput[] = [];
      if (normalizedEmail) {
        pendingEmails.push({
          doctorId: doctor.id,
          appointmentId: appointment.id,
          recipientEmail: normalizedEmail,
          subject: `Serial #${appointment.serial} Confirmed — ${chamber.name.en}`,
          template: 'booking_confirmed',
          message: `Dear ${patient.name},\n\nYour appointment with ${doctor.name.en} is confirmed.\nSerial: #${appointment.serial}\nChamber: ${chamber.name.en}\nDate & Time: ${session.date} (${session.startTime}–${session.endTime})\nExpected Fee: ৳${feeSuggestion.suggestedFee}\nTracking Token: ${appointment.trackingToken}\n\nPlease arrive 15 minutes before your estimated window.`,
          doctorName: doctor.name.en,
          actionUrl: `/booking/${appointment.trackingToken}`,
          actionLabel: 'Track Live Serial',
          isDemo: doctor.isDemo,
        });
      }

      return {
        ok: true as const,
        isDuplicate: false as const,
        appointment,
        patient,
        session,
        chamber,
        notification,
        pendingEmails,
      };
    });

    if (!result.ok) {
      throw new DomainError(
        result.errorCode,
        result.errorMessage,
        result.errorStatus,
      );
    }

    if (!result.isDuplicate) {
      await this.dispatchEmails(result.pendingEmails);
      this.realtimeBus.publish(doctorId, {
        type: 'booking.created',
        sessionId: result.session.id,
        chamberId: result.chamber.id,
        payload: {
          appointmentId: result.appointment.id,
          serial: result.appointment.serial,
          source: result.appointment.source,
          booked: result.session.booked,
          onlineBooked: result.session.onlineBooked,
          walkInBooked: result.session.walkInBooked,
          lastSerial: result.session.lastSerial,
        },
      });
    }

    return {
      appointment: result.appointment,
      patient: result.patient,
      session: result.session,
      chamber: result.chamber,
      notification: result.notification,
    };
  }

  async createPanelBooking(
    rawInput: PanelBookingInput,
    actor: Actor | null,
  ): Promise<BookingResult> {
    if (!actor) {
      throw new DomainError('UNAUTHORIZED', 'Authentication is required.', 401);
    }

    const parsed = PanelBookingInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new DomainError(
        'VALIDATION_ERROR',
        firstIssue?.message ?? 'Invalid panel booking details.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;

    const result = await this.store.withTransaction((state) => {
      const doctor = state.doctors.find(
        (d) => d.id === actor.doctorId && d.status === 'active',
      );
      if (!doctor) {
        throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
      }

      const session = state.sessions.find(
        (s) => s.id === input.sessionId && s.doctorId === actor.doctorId,
      );
      assertSessionOpen(session);

      if (
        actor.role === 'assistant' &&
        !actor.chamberIds.includes(session.chamberId)
      ) {
        throw new DomainError(
          'FORBIDDEN_CHAMBER',
          'You do not have permission to manage bookings for this chamber.',
          403,
        );
      }

      const chamber = state.chambers.find(
        (c) => c.id === session.chamberId && c.doctorId === actor.doctorId,
      );
      assertChamberActive(chamber);

      if (chamber.bookingMode === 'info_only') {
        throw new DomainError(
          'BOOKING_NOT_ALLOWED_INFO_ONLY',
          'This chamber is info-only and does not accept bookings.',
          400,
        );
      }

      if (chamber.bookingMode === 'quota') {
        throw new DomainError(
          'WALKIN_NOT_ALLOWED_ON_QUOTA',
          'Walk-in and panel serials are disabled for diagnostic quota chambers.',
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

      const nowIso = new Date().toISOString();
      const patient = resolveOrCreatePatient(state, {
        doctorId: actor.doctorId,
        patientId: input.patientId,
        name: input.patientName,
        age: input.age,
        gender: input.gender,
        phone: input.phone,
        nowIso,
      });

      const feeSuggestion = suggestVisitFee(
        chamber,
        patient.lastVisitAt,
        input.visitType,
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
        source: input.source,
        visitType: feeSuggestion.visitType as VisitType,
        status: input.source === 'walk_in' ? 'arrived' : 'booked',
        patientSnapshot: {
          name: patient.name,
          age: patient.age,
          gender: patient.gender,
          phone: patient.phone,
          ...(patient.email ? { email: patient.email } : {}),
        },
        chiefComplaint: input.chiefComplaint,
        feeExpected: feeSuggestion.suggestedFee,
        feePaid,
        privacyConsent: true,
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

      const auditLog = AuditLogSchema.parse({
        id: `aud-${randomUUID()}`,
        doctorId: actor.doctorId,
        actorId: actor.accountId,
        actorRole: actor.role,
        action: 'panel_booking_created',
        targetType: 'appointment',
        targetId: appointment.id,
        metadata: {
          sessionId: session.id,
          chamberId: chamber.id,
          serial: appointment.serial,
          source: appointment.source,
        },
        at: nowIso,
      });
      state.auditLogs.push(auditLog);

      const notification = this.smsAdapter.queueSmsInState(state, {
        doctorId: actor.doctorId,
        appointmentId: appointment.id,
        recipientPhone: patient.phone,
        template: 'booking_confirmed',
        message: `Serial #${appointment.serial} registered at ${chamber.name.en} on ${session.date}. Track: /booking/${appointment.trackingToken}`,
      });

      return {
        appointment,
        patient,
        session,
        chamber,
        notification,
      };
    });

    this.realtimeBus.publish(actor.doctorId, {
      type: 'booking.created',
      sessionId: result.session.id,
      chamberId: result.chamber.id,
      payload: {
        appointmentId: result.appointment.id,
        serial: result.appointment.serial,
        source: result.appointment.source,
        booked: result.session.booked,
        onlineBooked: result.session.onlineBooked,
        walkInBooked: result.session.walkInBooked,
        lastSerial: result.session.lastSerial,
      },
    });

    return result;
  }

  async cancelByToken(
    token: string,
    doctorId: string = DEMO_DOCTOR_ID,
  ): Promise<CancelBookingResult> {
    const trimmedToken = token.trim();
    if (!trimmedToken) {
      throw new DomainError('INVALID_TOKEN', 'Tracking token is required.', 400);
    }

    const result = await this.store.withTransaction((state) => {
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

      if (!canTransitionStatus(appointment.status, 'cancelled')) {
        throw new DomainError(
          'INVALID_STATUS_TRANSITION',
          `Cannot cancel booking while status is '${appointment.status}'.`,
          409,
        );
      }

      const session = state.sessions.find(
        (s) => s.id === appointment.sessionId && s.doctorId === doctorId,
      );
      if (!session) {
        throw new DomainError('SESSION_NOT_FOUND', 'Session not found.', 404);
      }

      const nowIso = new Date().toISOString();
      appointment.status = 'cancelled';
      appointment.updatedAt = nowIso;

      session.booked = Math.max(0, session.booked - 1);
      if (appointment.source === 'online') {
        session.onlineBooked = Math.max(0, session.onlineBooked - 1);
      } else {
        session.walkInBooked = Math.max(0, session.walkInBooked - 1);
      }

      const chamber = state.chambers.find(
        (c) => c.id === appointment.chamberId && c.doctorId === doctorId,
      );

      const notification = this.smsAdapter.queueSmsInState(state, {
        doctorId,
        appointmentId: appointment.id,
        recipientPhone: appointment.patientSnapshot.phone,
        template: 'booking_cancelled',
        message: `Serial #${appointment.serial} at ${chamber?.name.en ?? 'the chamber'} on ${session.date} has been cancelled.`,
      });

      const doctor = state.doctors.find((d) => d.id === doctorId);
      const pendingEmails: SendEmailInput[] = [];
      if (appointment.patientSnapshot.email) {
        pendingEmails.push({
          doctorId,
          appointmentId: appointment.id,
          recipientEmail: appointment.patientSnapshot.email,
          subject: `Serial #${appointment.serial} Cancelled — ${chamber?.name.en ?? 'Chamber'}`,
          template: 'booking_cancelled',
          message: `Dear ${appointment.patientSnapshot.name},\n\nYour appointment (Serial #${appointment.serial}) at ${chamber?.name.en ?? 'the chamber'} on ${session.date} has been cancelled as requested.\n\nYou can book a new serial anytime from the chamber website.`,
          doctorName: doctor?.name.en,
          actionUrl: '/book',
          actionLabel: 'Book Another Serial',
          isDemo: doctor?.isDemo,
        });
      }

      return {
        appointment,
        session,
        notification,
        pendingEmails,
      };
    });

    await this.dispatchEmails(result.pendingEmails);

    this.realtimeBus.publish(doctorId, {
      type: 'booking.cancelled',
      sessionId: result.session.id,
      chamberId: result.appointment.chamberId,
      payload: {
        appointmentId: result.appointment.id,
        serial: result.appointment.serial,
        booked: result.session.booked,
        onlineBooked: result.session.onlineBooked,
        walkInBooked: result.session.walkInBooked,
        lastSerial: result.session.lastSerial,
      },
    });

    return {
      appointment: result.appointment,
      session: result.session,
      notification: result.notification,
    };
  }
}

export interface ServerContext {
  store: DataStore;
  smsAdapter: SmsAdapter;
  realtimeBus: RealtimeBus;
  authAdapter: AuthAdapter;
  bookingService: BookingService;
}

/**
 * Creates an isolated server context backed by the given JSON store path (ideal for tests).
 */
export function createServerContext(dbPath?: string): ServerContext {
  const store = new LocalJsonStore(dbPath);
  const smsAdapter = new MockSmsAdapter(store);
  const realtimeBus = new SseRealtimeBus();
  const authAdapter = new DemoAuthAdapter(store);
  const bookingService = new BookingService(store, smsAdapter, realtimeBus);

  return {
    store,
    smsAdapter,
    realtimeBus,
    authAdapter,
    bookingService,
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __mychamberServerContext: ServerContext | undefined;
}

/**
 * Returns the process-wide server context singleton (safe across Next.js dev HMR reloads).
 */
export function getServerContext(): ServerContext {
  if (!globalThis.__mychamberServerContext) {
    globalThis.__mychamberServerContext = createServerContext();
  }
  return globalThis.__mychamberServerContext;
}

import type {
  Appointment,
  AuditLog,
  Chamber,
  ContentItem,
  Doctor,
  DoorRequest,
  Holiday,
  Membership,
  Notification,
  Patient,
  Payment,
  Report,
  Role,
  ScheduleException,
  ScheduleRule,
  Session,
  Visit,
} from '@mychamber/shared';

export interface OtpChallenge {
  id: string;
  doctorId: string;
  phone: string;
  code: string;
  expiresAt: string;
  verified: boolean;
  attempts: number;
  createdAt: string;
}

export interface QueueUndoSnapshot {
  id: string;
  doctorId: string;
  sessionId: string;
  action: string;
  session: Session;
  appointments: Appointment[];
  createdAt: string;
}

export interface DatabaseState {
  version: number;
  doctors: Doctor[];
  memberships: Membership[];
  chambers: Chamber[];
  scheduleRules: ScheduleRule[];
  scheduleExceptions: ScheduleException[];
  holidays: Holiday[];
  sessions: Session[];
  patients: Patient[];
  appointments: Appointment[];
  doorRequests: DoorRequest[];
  visits: Visit[];
  payments: Payment[];
  reports: Report[];
  contents: ContentItem[];
  notifications: Notification[];
  auditLogs: AuditLog[];
  otpChallenges: OtpChallenge[];
  undoSnapshots: QueueUndoSnapshot[];
}

export interface DataStore {
  read(): Promise<DatabaseState>;
  withTransaction<T>(fn: (state: DatabaseState) => Promise<T> | T): Promise<T>;
}

export interface OtpSendResult {
  challengeId: string;
  phone: string;
  code: string;
  expiresAt: string;
  notification: Notification;
}

export interface QueueSmsInput {
  doctorId: string;
  appointmentId?: string;
  recipientPhone: string;
  template: string;
  message: string;
  sendAt?: string;
}

export interface SmsAdapter {
  sendOtp(doctorId: string, phone: string): Promise<OtpSendResult>;
  verifyOtp(doctorId: string, phone: string, code: string): Promise<boolean>;
  verifyOtpInState(
    state: DatabaseState,
    doctorId: string,
    phone: string,
    code: string,
  ): boolean;
  queueSms(input: QueueSmsInput): Promise<Notification>;
  queueSmsInState(state: DatabaseState, input: QueueSmsInput): Notification;
  getOutbox(doctorId: string, limit?: number): Promise<Notification[]>;
}

export interface SendEmailInput {
  doctorId: string;
  appointmentId?: string;
  recipientEmail: string;
  subject: string;
  template: string;
  message: string;
  html?: string;
  sendAt?: string;
  actionUrl?: string;
  actionLabel?: string;
  doctorName?: string;
  isDemo?: boolean;
}

export interface EmailAdapter {
  readonly mode: 'mock' | 'resend';
  queueEmailInState(state: DatabaseState, input: SendEmailInput): Notification;
  sendEmail(input: SendEmailInput): Promise<Notification>;
  getEmailOutbox(doctorId: string, limit?: number): Promise<Notification[]>;
}

export type RealtimeEventType =
  | 'booking.created'
  | 'booking.cancelled'
  | 'queue.updated'
  | 'session.updated'
  | 'session.delayed'
  | 'session.cancelled'
  | 'session.ended';

export interface RealtimeEvent {
  type: RealtimeEventType;
  doctorId: string;
  sessionId?: string;
  chamberId?: string;
  payload?: Record<string, unknown>;
  at: string;
}

export type RealtimeEventInput = Omit<RealtimeEvent, 'doctorId' | 'at'> & {
  doctorId?: string;
  at?: string;
};

export type RealtimeListener = (event: RealtimeEvent) => void;

export interface RealtimeBus {
  publish(doctorId: string, event: RealtimeEventInput): void;
  subscribe(doctorId: string, listener: RealtimeListener): () => void;
}

export interface Actor {
  accountId: string;
  authUserId: string;
  doctorId: string;
  role: Role;
  name: string;
  chamberIds: string[];
}

export interface DemoAccountDescriptor {
  accountId: string;
  authUserId: string;
  doctorId: string;
  role: Role;
  name: string;
  chamberIds: string[];
  labelEn: string;
  labelBn: string;
}

export interface SessionRequestLike {
  cookies?: {
    get(name: string): { value: string } | undefined;
  };
  headers?: Headers;
}

export interface AuthAdapter {
  readonly cookieName: string;
  createSessionCookie(accountId: string): string;
  getActorFromCookie(cookieValue?: string | null): Promise<Actor | null>;
  getSession(req: SessionRequestLike): Promise<Actor | null>;
}

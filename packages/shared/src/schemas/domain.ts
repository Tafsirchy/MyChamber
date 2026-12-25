import { z } from 'zod';

export const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_YYYYMMDD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const LocaleSchema = z.enum(['en', 'bn']);
export const ThemePresetSchema = z.enum(['teal', 'blue', 'plum']);

export const LocalizedTextSchema = z.object({
  en: z.string(),
  bn: z.string(),
});
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

export const BookingModeSchema = z.enum(['full', 'quota', 'info_only']);
export type BookingMode = z.infer<typeof BookingModeSchema>;

export const AppointmentStatusSchema = z.enum([
  'booked',
  'arrived',
  'in_consultation',
  'done',
  'skipped',
  'cancelled',
  'no_show',
]);
export type AppointmentStatus = z.infer<typeof AppointmentStatusSchema>;

export const VisitTypeSchema = z.enum(['new', 'follow_up', 'report']);
export type VisitType = z.infer<typeof VisitTypeSchema>;

export const BookingSourceSchema = z.enum([
  'online',
  'walk_in',
  'phone',
  'door_qr',
]);
export type BookingSource = z.infer<typeof BookingSourceSchema>;

export const GenderSchema = z.enum(['male', 'female', 'other']);
export type Gender = z.infer<typeof GenderSchema>;

export const RoleSchema = z.enum(['super_admin', 'doctor', 'assistant']);
export type Role = z.infer<typeof RoleSchema>;

export const SessionStatusSchema = z.enum([
  'open',
  'paused',
  'cancelled',
  'ended',
]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const DoctorSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  domains: z.array(z.string()).default([]),
  name: LocalizedTextSchema,
  degrees: LocalizedTextSchema,
  specialty: LocalizedTextSchema,
  designation: LocalizedTextSchema.optional(),
  bio: LocalizedTextSchema,
  bmdcNo: z.string().min(1),
  isDemo: z.boolean().default(false),
  phone: z.string().min(1),
  whatsapp: z.string().optional(),
  email: z.string().email().optional(),
  photoUrl: z.string().optional(),
  languages: z.array(z.string()).default(['en', 'bn']),
  experienceYears: z.number().int().nonnegative().optional(),
  defaultLocale: LocaleSchema.default('en'),
  theme: z.object({
    preset: ThemePresetSchema.default('teal'),
    showTestimonials: z.boolean().default(false),
    sectionOrder: z.array(z.string()).optional(),
  }),
  assistantPermissions: z
    .object({
      canViewCash: z.boolean().default(true),
      canViewReports: z.boolean().default(false),
      canViewPrivateNotes: z.boolean().default(false),
      canCapturePrescription: z.boolean().default(true),
    })
    .default({
      canViewCash: true,
      canViewReports: false,
      canViewPrivateNotes: false,
      canCapturePrescription: true,
    }),
  lateSkipOffset: z.number().int().min(1).default(2),
  plan: z.enum(['starter', 'pro', 'demo']).default('demo'),
  status: z.enum(['active', 'suspended', 'draft']).default('active'),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Doctor = z.infer<typeof DoctorSchema>;

export const MembershipSchema = z.object({
  id: z.string().min(1),
  authUserId: z.string().min(1),
  doctorId: z.string().min(1),
  role: RoleSchema,
  name: z.string().min(1),
  chamberIds: z.array(z.string()).default([]),
  active: z.boolean().default(true),
  createdAt: z.string(),
});
export type Membership = z.infer<typeof MembershipSchema>;

export const ChamberSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  slug: z.string().min(1),
  name: LocalizedTextSchema,
  area: LocalizedTextSchema,
  address: LocalizedTextSchema,
  mapUrl: z.string().optional(),
  geo: z
    .object({
      lat: z.number(),
      lng: z.number(),
    })
    .optional(),
  contactPhone: z.string().min(1),
  bookingMode: BookingModeSchema,
  fees: z.object({
    new: z.number().nonnegative(),
    followUp: z.number().nonnegative(),
    report: z.number().nonnegative(),
  }),
  followUpDays: z.number().int().nonnegative().default(14),
  reportFreeDays: z.number().int().nonnegative().default(7),
  avgConsultMinutes: z.number().int().positive().default(10),
  lateSkipOffset: z.number().int().min(1).default(2),
  active: z.boolean().default(true),
});
export type Chamber = z.infer<typeof ChamberSchema>;

export const WeekOfMonthSchema = z.union([
  z.literal('all'),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);
export type WeekOfMonth = z.infer<typeof WeekOfMonthSchema>;

export const ScheduleRuleSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  chamberId: z.string().min(1),
  weekday: z.number().int().min(0).max(6),
  weekOfMonth: WeekOfMonthSchema.default('all'),
  biweeklyParity: z.enum(['every', 'odd', 'even']).default('every'),
  startTime: z.string().regex(TIME_HHMM_REGEX),
  endTime: z.string().regex(TIME_HHMM_REGEX),
  onlineCapacity: z.number().int().nonnegative(),
  walkInCapacity: z.number().int().nonnegative(),
  active: z.boolean().default(true),
});
export type ScheduleRule = z.infer<typeof ScheduleRuleSchema>;

export const ScheduleExceptionSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  chamberId: z.string().min(1),
  date: z.string().regex(DATE_YYYYMMDD_REGEX),
  type: z.enum(['cancelled', 'modified', 'added']),
  startTime: z.string().regex(TIME_HHMM_REGEX).optional(),
  endTime: z.string().regex(TIME_HHMM_REGEX).optional(),
  onlineCapacity: z.number().int().nonnegative().optional(),
  walkInCapacity: z.number().int().nonnegative().optional(),
  reason: z.string().optional(),
});
export type ScheduleException = z.infer<typeof ScheduleExceptionSchema>;

export const HolidaySchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  chamberId: z.string().min(1).nullable().default(null),
  from: z.string().regex(DATE_YYYYMMDD_REGEX),
  to: z.string().regex(DATE_YYYYMMDD_REGEX),
  message: LocalizedTextSchema,
  createdAt: z.string(),
});
export type Holiday = z.infer<typeof HolidaySchema>;

export const SessionSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  chamberId: z.string().min(1),
  date: z.string().regex(DATE_YYYYMMDD_REGEX),
  startTime: z.string().regex(TIME_HHMM_REGEX),
  endTime: z.string().regex(TIME_HHMM_REGEX),
  onlineCapacity: z.number().int().nonnegative(),
  walkInCapacity: z.number().int().nonnegative(),
  capacity: z.number().int().nonnegative(),
  onlineBooked: z.number().int().nonnegative().default(0),
  walkInBooked: z.number().int().nonnegative().default(0),
  booked: z.number().int().nonnegative().default(0),
  lastSerial: z.number().int().nonnegative().default(0),
  currentSerial: z.number().int().nonnegative().default(0),
  delayMinutes: z.number().int().nonnegative().default(0),
  status: SessionStatusSchema.default('open'),
  expectedCash: z.number().nonnegative().optional(),
  countedCash: z.number().nonnegative().optional(),
  cashVariance: z.number().optional(),
  endedAt: z.string().optional(),
});
export type Session = z.infer<typeof SessionSchema>;

export const AppointmentSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  chamberId: z.string().min(1),
  sessionId: z.string().min(1),
  patientId: z.string().min(1),
  serial: z.number().int().positive(),
  queueOrder: z.number().nonnegative(),
  trackingToken: z.string().min(1),
  idempotencyKey: z.string().optional(),
  source: BookingSourceSchema,
  visitType: VisitTypeSchema,
  status: AppointmentStatusSchema,
  patientSnapshot: z.object({
    name: z.string().min(1),
    age: z.number().int().min(0).max(120),
    gender: GenderSchema.optional(),
    phone: z.string().min(1),
    email: z.string().email().optional(),
  }),
  chiefComplaint: z.string().max(500).optional(),
  priorityReason: z.string().optional(),
  feeExpected: z.number().nonnegative(),
  feePaid: z.number().nonnegative().default(0),
  followUpDate: z.string().optional(),
  privacyConsent: z.boolean(),
  guardianConsent: z.boolean().optional(),
  approvalStatus: z.enum(['approved', 'pending', 'rejected']).default('approved'),
  calledAt: z.string().optional(),
  doneAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Appointment = z.infer<typeof AppointmentSchema>;

export const PatientSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  patientNo: z.string().min(1),
  name: z.string().min(1),
  age: z.number().int().min(0).max(120),
  gender: GenderSchema.optional(),
  phone: z.string().min(1),
  email: z.string().email().optional(),
  lastVisitAt: z.string().nullable().default(null),
  noShowCount: z.number().int().nonnegative().default(0),
  createdAt: z.string(),
});
export type Patient = z.infer<typeof PatientSchema>;

export const VisitSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  chamberId: z.string().min(1),
  patientId: z.string().min(1),
  appointmentId: z.string().min(1),
  visitType: VisitTypeSchema,
  doctorNote: z.string().optional(),
  prescriptionPath: z.string().optional(),
  followUpDate: z.string().optional(),
  createdAt: z.string(),
});
export type Visit = z.infer<typeof VisitSchema>;

export const PaymentSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  chamberId: z.string().min(1),
  sessionId: z.string().min(1),
  appointmentId: z.string().min(1),
  amount: z.number().nonnegative(),
  visitType: VisitTypeSchema,
  discountAmount: z.number().nonnegative().default(0),
  discountReason: z.string().optional(),
  receivedBy: z.string().min(1),
  createdAt: z.string(),
});
export type Payment = z.infer<typeof PaymentSchema>;

export const ReportSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  appointmentId: z.string().min(1),
  patientId: z.string().min(1),
  storagePath: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  size: z.number().int().positive(),
  deleteAfter: z.string(),
  createdAt: z.string(),
});
export type Report = z.infer<typeof ReportSchema>;

export const ContentItemSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  type: z.enum(['service', 'faq', 'article', 'video', 'gallery']),
  slug: z.string().min(1),
  title: LocalizedTextSchema,
  body: LocalizedTextSchema,
  mediaUrl: z.string().optional(),
  sortOrder: z.number().int().default(0),
  published: z.boolean().default(true),
  updatedAt: z.string(),
});
export type ContentItem = z.infer<typeof ContentItemSchema>;

export const NotificationSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  appointmentId: z.string().optional(),
  channel: z.enum(['sms', 'whatsapp', 'email', 'in_app']),
  recipientPhone: z.string().default(''),
  recipientEmail: z.string().email().optional(),
  subject: z.string().optional(),
  template: z.string().min(1),
  message: z.string().min(1),
  sendAt: z.string(),
  status: z.enum(['queued', 'sent', 'failed']).default('queued'),
  attempts: z.number().int().nonnegative().default(0),
  createdAt: z.string(),
});
export type Notification = z.infer<typeof NotificationSchema>;

export const AuditLogSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  actorId: z.string().min(1),
  actorRole: RoleSchema,
  action: z.string().min(1),
  targetType: z.string().min(1),
  targetId: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()).optional(),
  at: z.string(),
});
export type AuditLog = z.infer<typeof AuditLogSchema>;

export const OnlineBookingInputSchema = z
  .object({
    sessionId: z.string().min(1),
    patientName: z.string().trim().min(2).max(100),
    age: z.number().int().min(0).max(120),
    gender: GenderSchema.optional(),
    phone: z
      .string()
      .regex(BD_PHONE_REGEX, 'Enter a valid 11-digit Bangladeshi mobile number'),
    email: z
      .union([
        z.string().trim().email('Enter a valid email address'),
        z.literal(''),
      ])
      .optional(),
    visitType: VisitTypeSchema,
    chiefComplaint: z.string().trim().max(500).optional(),
    otpCode: z.string().regex(/^\d{4,6}$/).optional(),
    idempotencyKey: z.string().min(1).optional(),
    privacyConsent: z.literal(true),
    guardianConsent: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.age < 18 && data.guardianConsent !== true) {
      ctx.addIssue({
        code: 'custom',
        path: ['guardianConsent'],
        message: 'Guardian consent is required for patients under 18.',
      });
    }
  });
export type OnlineBookingInput = z.infer<typeof OnlineBookingInputSchema>;

export const PanelBookingInputSchema = z.object({
  sessionId: z.string().min(1),
  patientName: z.string().trim().min(2).max(100),
  age: z.number().int().min(0).max(120),
  gender: GenderSchema.optional(),
  phone: z
    .string()
    .regex(BD_PHONE_REGEX, 'Enter a valid 11-digit Bangladeshi mobile number'),
  visitType: VisitTypeSchema,
  source: z.enum(['walk_in', 'phone', 'door_qr']).default('walk_in'),
  chiefComplaint: z.string().trim().max(500).optional(),
  patientId: z.string().min(1).optional(),
  feePaid: z.number().nonnegative().optional(),
});
export type PanelBookingInput = z.infer<typeof PanelBookingInputSchema>;

export const DoorRequestStatusSchema = z.enum([
  'pending_door',
  'approved',
  'rejected',
]);
export type DoorRequestStatus = z.infer<typeof DoorRequestStatusSchema>;

export const DoorRequestSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  chamberId: z.string().min(1),
  sessionId: z.string().min(1),
  patientName: z.string().trim().min(2).max(100),
  age: z.number().int().min(0).max(120),
  gender: GenderSchema.optional(),
  phone: z
    .string()
    .regex(BD_PHONE_REGEX, 'Enter a valid 11-digit Bangladeshi mobile number'),
  visitType: VisitTypeSchema,
  chiefComplaint: z.string().trim().max(500).optional(),
  privacyConsent: z.literal(true),
  guardianConsent: z.boolean().optional(),
  status: DoorRequestStatusSchema.default('pending_door'),
  appointmentId: z.string().min(1).optional(),
  reviewedBy: z.string().min(1).optional(),
  reviewedAt: z.string().optional(),
  rejectionReason: z.string().trim().max(300).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DoorRequest = z.infer<typeof DoorRequestSchema>;

export const DoorRequestInputSchema = z
  .object({
    sessionId: z.string().min(1).optional(),
    patientName: z.string().trim().min(2).max(100),
    age: z.number().int().min(0).max(120),
    gender: GenderSchema.optional(),
    phone: z
      .string()
      .regex(BD_PHONE_REGEX, 'Enter a valid 11-digit Bangladeshi mobile number'),
    visitType: VisitTypeSchema.default('new'),
    chiefComplaint: z.string().trim().max(500).optional(),
    privacyConsent: z.literal(true),
    guardianConsent: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.age < 18 && data.guardianConsent !== true) {
      ctx.addIssue({
        code: 'custom',
        path: ['guardianConsent'],
        message: 'Guardian consent is required for patients under 18.',
      });
    }
  });
export type DoorRequestInput = z.infer<typeof DoorRequestInputSchema>;

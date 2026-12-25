import { randomUUID } from 'node:crypto';
import {
  AuditLogSchema,
  BookingModeSchema,
  ContentItemSchema,
  LocaleSchema,
  LocalizedTextSchema,
  ThemePresetSchema,
  getDhakaTodayDate,
  type ContentItem,
} from '@mychamber/shared';
import { z } from 'zod';
import type { Actor, DataStore } from '../adapters/types';
import { DomainError } from './booking-service';

export const UpdateContentItemInputSchema = z.object({
  id: z.string().min(1).optional(),
  type: z.enum(['service', 'faq', 'article', 'video', 'gallery']),
  slug: z.string().min(1),
  title: LocalizedTextSchema,
  body: LocalizedTextSchema,
  mediaUrl: z.string().optional(),
  sortOrder: z.number().int().default(0),
  published: z.boolean().default(true),
});

export const UpdateDoctorProfileInputSchema = z.object({
  kind: z.literal('profile'),
  name: LocalizedTextSchema.optional(),
  degrees: LocalizedTextSchema.optional(),
  specialty: LocalizedTextSchema.optional(),
  designation: LocalizedTextSchema.optional(),
  bio: LocalizedTextSchema.optional(),
  phone: z.string().min(1).optional(),
  whatsapp: z.string().optional(),
  email: z.string().email().optional(),
  experienceYears: z.number().int().nonnegative().optional(),
});

export const UpdateSettingsInputSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').optional(),
  defaultLocale: LocaleSchema.optional(),
  lateSkipOffset: z.number().int().min(1).optional(),
  theme: z
    .object({
      preset: ThemePresetSchema.optional(),
      showTestimonials: z.boolean().optional(),
      sectionOrder: z.array(z.string()).optional(),
    })
    .optional(),
  assistantPermissions: z
    .object({
      canViewCash: z.boolean().optional(),
      canViewReports: z.boolean().optional(),
      canViewPrivateNotes: z.boolean().optional(),
      canViewNotes: z.boolean().optional(),
      canCapturePrescription: z.boolean().optional(),
    })
    .optional(),
  chambers: z
    .array(
      z.object({
        id: z.string().min(1),
        bookingMode: BookingModeSchema.optional(),
        fees: z
          .object({
            new: z.number().nonnegative(),
            followUp: z.number().nonnegative(),
            report: z.number().nonnegative(),
          })
          .optional(),
        followUpDays: z.number().int().nonnegative().optional(),
        reportFreeDays: z.number().int().nonnegative().optional(),
        avgConsultMinutes: z.number().int().positive().optional(),
        lateSkipOffset: z.number().int().min(1).optional(),
        active: z.boolean().optional(),
      }),
    )
    .optional(),
});
export type UpdateSettingsInput = z.infer<typeof UpdateSettingsInputSchema>;

function assertDoctorActor(actor: Actor | null): asserts actor is Actor {
  if (!actor) {
    throw new DomainError('UNAUTHORIZED', 'Authentication is required.', 401);
  }
  if (actor.role !== 'doctor' && actor.role !== 'super_admin') {
    throw new DomainError(
      'FORBIDDEN',
      'Doctor permissions are required for this operation.',
      403,
    );
  }
}

/**
 * Manages public doctor site content, bilingual services/FAQs, theme presets,
 * chamber/assistant permission settings, and doctor-only analytical overviews.
 */
export class ContentService {
  constructor(private readonly store: DataStore) {}

  async getPublicSiteData(doctorId: string) {
    const state = await this.store.read();
    const doctor = state.doctors.find(
      (d) => d.id === doctorId && d.status === 'active',
    );
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const todayStr = getDhakaTodayDate();

    const chambers = state.chambers.filter(
      (c) => c.doctorId === doctor.id && c.active,
    );
    const scheduleRules = state.scheduleRules.filter(
      (r) => r.doctorId === doctor.id && r.active,
    );
    const sessions = state.sessions
      .filter(
        (s) =>
          s.doctorId === doctor.id &&
          s.date >= todayStr &&
          s.status !== 'cancelled',
      )
      .sort((a, b) =>
        a.date !== b.date
          ? a.date.localeCompare(b.date)
          : a.startTime.localeCompare(b.startTime),
      )
      .map((s) => ({
        id: s.id,
        chamberId: s.chamberId,
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        onlineCapacity: s.onlineCapacity,
        walkInCapacity: s.walkInCapacity,
        capacity: s.capacity,
        onlineBooked: s.onlineBooked,
        walkInBooked: s.walkInBooked,
        booked: s.booked,
        currentSerial: s.currentSerial,
        delayMinutes: s.delayMinutes,
        status: s.status,
      }));
    const holidays = state.holidays.filter(
      (h) => h.doctorId === doctor.id && h.to >= todayStr,
    );
    const contents = state.contents
      .filter((c) => c.doctorId === doctor.id && c.published)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return {
      doctor: {
        id: doctor.id,
        slug: doctor.slug,
        name: doctor.name,
        degrees: doctor.degrees,
        specialty: doctor.specialty,
        designation: doctor.designation,
        bio: doctor.bio,
        bmdcNo: doctor.bmdcNo,
        isDemo: doctor.isDemo,
        phone: doctor.phone,
        whatsapp: doctor.whatsapp,
        email: doctor.email,
        photoUrl: doctor.photoUrl,
        languages: doctor.languages,
        experienceYears: doctor.experienceYears,
        defaultLocale: doctor.defaultLocale,
        theme: doctor.theme,
      },
      chambers,
      scheduleRules,
      sessions,
      holidays,
      contents,
    };
  }

  async getContentWorkspace(actor: Actor | null) {
    assertDoctorActor(actor);

    const state = await this.store.read();
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const contents = state.contents
      .filter((c) => c.doctorId === actor.doctorId)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return { doctor, contents };
  }

  async updateContentItem(actor: Actor | null, rawInput: unknown) {
    assertDoctorActor(actor);

    const profileParsed = UpdateDoctorProfileInputSchema.safeParse(rawInput);
    if (profileParsed.success) {
      const profileInput = profileParsed.data;
      return this.store.withTransaction((state) => {
        const doctor = state.doctors.find((d) => d.id === actor.doctorId);
        if (!doctor) {
          throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
        }

        const nowIso = new Date().toISOString();
        if (profileInput.name) doctor.name = profileInput.name;
        if (profileInput.degrees) doctor.degrees = profileInput.degrees;
        if (profileInput.specialty) doctor.specialty = profileInput.specialty;
        if (profileInput.designation) doctor.designation = profileInput.designation;
        if (profileInput.bio) doctor.bio = profileInput.bio;
        if (profileInput.phone) doctor.phone = profileInput.phone;
        if (profileInput.whatsapp !== undefined) {
          doctor.whatsapp = profileInput.whatsapp;
        }
        if (profileInput.email !== undefined) doctor.email = profileInput.email;
        if (profileInput.experienceYears !== undefined) {
          doctor.experienceYears = profileInput.experienceYears;
        }
        doctor.updatedAt = nowIso;

        state.auditLogs.push(
          AuditLogSchema.parse({
            id: `aud-${randomUUID()}`,
            doctorId: actor.doctorId,
            actorId: actor.accountId,
            actorRole: actor.role,
            action: 'doctor_profile_updated',
            targetType: 'doctor',
            targetId: doctor.id,
            at: nowIso,
          }),
        );

        return { doctor };
      });
    }

    const itemParsed = UpdateContentItemInputSchema.safeParse(rawInput);
    if (!itemParsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        itemParsed.error.issues[0]?.message ?? 'Invalid content item details.',
        400,
        { issues: itemParsed.error.issues },
      );
    }
    const input = itemParsed.data;

    return this.store.withTransaction((state) => {
      const nowIso = new Date().toISOString();
      let item: ContentItem;

      if (input.id) {
        const existing = state.contents.find(
          (c) => c.id === input.id && c.doctorId === actor.doctorId,
        );
        if (!existing) {
          throw new DomainError(
            'CONTENT_NOT_FOUND',
            'Content item not found.',
            404,
          );
        }
        existing.type = input.type;
        existing.slug = input.slug;
        existing.title = input.title;
        existing.body = input.body;
        if (input.mediaUrl !== undefined) {
          existing.mediaUrl = input.mediaUrl || undefined;
        }
        existing.sortOrder = input.sortOrder;
        existing.published = input.published;
        existing.updatedAt = nowIso;
        item = existing;
      } else {
        item = ContentItemSchema.parse({
          id: `cnt-${randomUUID()}`,
          doctorId: actor.doctorId,
          type: input.type,
          slug: input.slug,
          title: input.title,
          body: input.body,
          ...(input.mediaUrl ? { mediaUrl: input.mediaUrl } : {}),
          sortOrder: input.sortOrder,
          published: input.published,
          updatedAt: nowIso,
        });
        state.contents.push(item);
      }

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'content_item_saved',
          targetType: 'content_item',
          targetId: item.id,
          metadata: { type: item.type, slug: item.slug },
          at: nowIso,
        }),
      );

      return item;
    });
  }

  async updateThemePreset(actor: Actor | null, presetInput: unknown) {
    assertDoctorActor(actor);

    const parsed = ThemePresetSchema.safeParse(presetInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Theme preset must be one of: teal, blue, plum.',
        400,
      );
    }
    const preset = parsed.data;

    return this.store.withTransaction((state) => {
      const doctor = state.doctors.find((d) => d.id === actor.doctorId);
      if (!doctor) {
        throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
      }

      const nowIso = new Date().toISOString();
      doctor.theme.preset = preset;
      doctor.updatedAt = nowIso;

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'theme_preset_updated',
          targetType: 'doctor',
          targetId: doctor.id,
          metadata: { preset },
          at: nowIso,
        }),
      );

      return { theme: doctor.theme };
    });
  }

  async getSettings(actor: Actor | null) {
    assertDoctorActor(actor);

    const state = await this.store.read();
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const chambers = state.chambers.filter(
      (c) => c.doctorId === actor.doctorId,
    );

    return { doctor, chambers };
  }

  async updateSettings(actor: Actor | null, rawInput: UpdateSettingsInput) {
    assertDoctorActor(actor);

    const parsed = UpdateSettingsInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid settings update.',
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

      const nowIso = new Date().toISOString();

      if (input.email !== undefined) {
        doctor.email = input.email;
      }
      if (input.defaultLocale !== undefined) {
        doctor.defaultLocale = input.defaultLocale;
      }
      if (input.lateSkipOffset !== undefined) {
        doctor.lateSkipOffset = input.lateSkipOffset;
      }
      if (input.theme) {
        if (input.theme.preset !== undefined) {
          doctor.theme.preset = input.theme.preset;
        }
        if (input.theme.showTestimonials !== undefined) {
          doctor.theme.showTestimonials = input.theme.showTestimonials;
        }
        if (input.theme.sectionOrder !== undefined) {
          doctor.theme.sectionOrder = input.theme.sectionOrder;
        }
      }
      if (input.assistantPermissions) {
        if (input.assistantPermissions.canViewCash !== undefined) {
          doctor.assistantPermissions.canViewCash =
            input.assistantPermissions.canViewCash;
        }
        if (input.assistantPermissions.canViewReports !== undefined) {
          doctor.assistantPermissions.canViewReports =
            input.assistantPermissions.canViewReports;
        }
        const privateNotesFlag =
          input.assistantPermissions.canViewPrivateNotes ??
          input.assistantPermissions.canViewNotes;
        if (privateNotesFlag !== undefined) {
          doctor.assistantPermissions.canViewPrivateNotes = privateNotesFlag;
        }
        if (input.assistantPermissions.canCapturePrescription !== undefined) {
          doctor.assistantPermissions.canCapturePrescription =
            input.assistantPermissions.canCapturePrescription;
        }
      }

      if (input.chambers) {
        for (const chUpdate of input.chambers) {
          const chamber = state.chambers.find(
            (c) => c.id === chUpdate.id && c.doctorId === actor.doctorId,
          );
          if (!chamber) {
            throw new DomainError(
              'CHAMBER_NOT_FOUND',
              `Chamber '${chUpdate.id}' not found.`,
              404,
            );
          }
          if (chUpdate.bookingMode !== undefined) {
            chamber.bookingMode = chUpdate.bookingMode;
          }
          if (chUpdate.fees !== undefined) {
            chamber.fees = chUpdate.fees;
          }
          if (chUpdate.followUpDays !== undefined) {
            chamber.followUpDays = chUpdate.followUpDays;
          }
          if (chUpdate.reportFreeDays !== undefined) {
            chamber.reportFreeDays = chUpdate.reportFreeDays;
          }
          if (chUpdate.avgConsultMinutes !== undefined) {
            chamber.avgConsultMinutes = chUpdate.avgConsultMinutes;
          }
          if (chUpdate.lateSkipOffset !== undefined) {
            chamber.lateSkipOffset = chUpdate.lateSkipOffset;
          }
          if (chUpdate.active !== undefined) {
            chamber.active = chUpdate.active;
          }
        }
      }

      doctor.updatedAt = nowIso;

      state.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'settings_updated',
          targetType: 'doctor',
          targetId: doctor.id,
          at: nowIso,
        }),
      );

      const chambers = state.chambers.filter(
        (c) => c.doctorId === actor.doctorId,
      );

      return { doctor, chambers };
    });
  }

  async getDoctorOverview(actor: Actor | null) {
    assertDoctorActor(actor);

    const state = await this.store.read();
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const todayStr = getDhakaTodayDate();
    const chambers = state.chambers.filter(
      (c) => c.doctorId === actor.doctorId,
    );
    const chamberMap = new Map(chambers.map((c) => [c.id, c]));

    const todaySessions = state.sessions
      .filter((s) => s.doctorId === actor.doctorId && s.date === todayStr)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const todaySessionIds = new Set(todaySessions.map((s) => s.id));

    const todayAppointments = state.appointments.filter(
      (a) => a.doctorId === actor.doctorId && todaySessionIds.has(a.sessionId),
    );
    const todayPayments = state.payments.filter(
      (p) =>
        p.doctorId === actor.doctorId &&
        (todaySessionIds.has(p.sessionId) ||
          p.createdAt.slice(0, 10) === todayStr),
    );

    const patientMap = new Map(
      state.patients
        .filter((p) => p.doctorId === actor.doctorId)
        .map((p) => [p.id, p]),
    );

    const chamberStats = chambers.map((chamber) => {
      const chSessions = todaySessions.filter(
        (s) => s.chamberId === chamber.id,
      );
      const chPayments = todayPayments.filter(
        (p) => p.chamberId === chamber.id,
      );
      return {
        chamberId: chamber.id,
        name: chamber.name,
        area: chamber.area,
        bookingMode: chamber.bookingMode,
        todayBooked: chSessions.reduce((sum, s) => sum + s.booked, 0),
        todayCapacity: chSessions.reduce((sum, s) => sum + s.capacity, 0),
        todayRevenue: chPayments.reduce((sum, p) => sum + p.amount, 0),
      };
    });

    const recentVisits = state.visits
      .filter((v) => v.doctorId === actor.doctorId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 15)
      .map((v) => ({
        ...v,
        patientName: patientMap.get(v.patientId)?.name ?? null,
        patientNo: patientMap.get(v.patientId)?.patientNo ?? null,
      }));

    const recentReports = state.reports
      .filter(
        (r) =>
          r.doctorId === actor.doctorId &&
          Date.now() <= Date.parse(r.deleteAfter),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 15)
      .map((r) => ({
        ...r,
        patientName: patientMap.get(r.patientId)?.name ?? null,
        patientNo: patientMap.get(r.patientId)?.patientNo ?? null,
      }));

    const recentAuditLogs = state.auditLogs
      .filter((a) => a.doctorId === actor.doctorId)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 20);

    return {
      today: todayStr,
      doctor,
      totals: {
        totalPatients: state.patients.filter(
          (p) => p.doctorId === actor.doctorId,
        ).length,
        todayAppointmentsCount: todayAppointments.length,
        todayDoneCount: todayAppointments.filter((a) => a.status === 'done')
          .length,
        todayWaitingCount: todayAppointments.filter(
          (a) =>
            a.status === 'booked' ||
            a.status === 'arrived' ||
            a.status === 'in_consultation',
        ).length,
        todayRevenue: todayPayments.reduce((sum, p) => sum + p.amount, 0),
        totalRevenue: state.payments
          .filter((p) => p.doctorId === actor.doctorId)
          .reduce((sum, p) => sum + p.amount, 0),
        pendingReportsCount: state.reports.filter(
          (r) =>
            r.doctorId === actor.doctorId &&
            Date.now() <= Date.parse(r.deleteAfter),
        ).length,
      },
      todaySessions: todaySessions.map((s) => ({
        ...s,
        chamberName: chamberMap.get(s.chamberId)?.name ?? null,
      })),
      chambers: chamberStats,
      recentVisits,
      recentReports,
      recentAuditLogs,
    };
  }
}

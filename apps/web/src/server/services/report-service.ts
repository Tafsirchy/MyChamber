import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import {
  AuditLogSchema,
  ReportSchema,
  VisitSchema,
  type Report,
  type Visit,
} from '@mychamber/shared';
import { z } from 'zod';
import type { FileStore } from '../adapters/local-file-store';
import type {
  Actor,
  DataStore,
  EmailAdapter,
  RealtimeBus,
  SendEmailInput,
} from '../adapters/types';
import { DomainError } from './booking-service';

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const UPLOAD_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const DOWNLOAD_TOKEN_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const DEFAULT_RETENTION_DAYS = 90;

export const ALLOWED_MIME_EXTENSIONS = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
} as const;

export type AllowedMimeType = keyof typeof ALLOWED_MIME_EXTENSIONS;

const EXTENSION_TO_MIME: Record<string, AllowedMimeType> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export const CreateSignedUploadInputSchema = z.object({
  doctorId: z.string().min(1),
  bookingToken: z.string().trim().min(1),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1),
  size: z.number().int().positive(),
});
export type CreateSignedUploadInput = z.infer<
  typeof CreateSignedUploadInputSchema
>;

export const UploadPatientReportInputSchema = z.object({
  uploadToken: z.string().min(1),
  buffer: z.instanceof(Buffer),
});
export type UploadPatientReportInput = z.infer<
  typeof UploadPatientReportInputSchema
>;

export const UploadPrescriptionPhotoInputSchema = z.object({
  appointmentId: z.string().min(1),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1),
  buffer: z.instanceof(Buffer),
});
export type UploadPrescriptionPhotoInput = z.infer<
  typeof UploadPrescriptionPhotoInputSchema
>;

interface SignedUploadPayload {
  purpose: 'upload';
  doctorId: string;
  appointmentId: string;
  patientId: string;
  bookingToken: string;
  fileName: string;
  mimeType: AllowedMimeType;
  maxSize: number;
  exp: number;
}

interface SignedDownloadPayload {
  purpose: 'download';
  doctorId: string;
  reportId: string;
  actorId: string;
  exp: number;
}

export interface ReportServiceTimeOptions {
  now?: Date;
}

function isAllowedMimeType(mimeType: string): mimeType is AllowedMimeType {
  return Object.prototype.hasOwnProperty.call(
    ALLOWED_MIME_EXTENSIONS,
    mimeType,
  );
}

/**
 * Verifies file header magic bytes match the declared MIME type so spoofed extensions/headers are rejected.
 */
export function verifyMagicBytes(
  buffer: Buffer,
  mimeType: AllowedMimeType,
): boolean {
  if (buffer.byteLength < 4) {
    return false;
  }

  switch (mimeType) {
    case 'application/pdf':
      // %PDF-
      return (
        buffer.byteLength >= 5 &&
        buffer[0] === 0x25 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x44 &&
        buffer[3] === 0x46 &&
        buffer[4] === 0x2d
      );
    case 'image/jpeg':
      // FF D8 FF
      return (
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );
    case 'image/png':
      // 89 50 4E 47 0D 0A 1A 0A
      return (
        buffer.byteLength >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/webp':
      // RIFF....WEBP
      return (
        buffer.byteLength >= 12 &&
        buffer[0] === 0x52 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x46 &&
        buffer[8] === 0x57 &&
        buffer[9] === 0x45 &&
        buffer[10] === 0x42 &&
        buffer[11] === 0x50
      );
  }
}

function sanitizeDisplayFileName(
  rawName: string,
  fallbackBase: string,
  ext: string,
): string {
  const normalized = rawName.replace(/\\/g, '/');
  const base = path.posix.basename(normalized);
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return `${fallbackBase}${ext}`;
  }
  return cleaned.slice(0, 120);
}

function sanitizePathSegment(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned) {
    throw new DomainError(
      'INVALID_STORAGE_PATH',
      'Invalid tenant identifier for file storage.',
      400,
    );
  }
  return cleaned;
}

/**
 * Builds an RFC 5987 Content-Disposition header with an ASCII-safe fallback filename
 * and UTF-8 percent-encoded `filename*` so Unicode/Bangla filenames never fail ByteString headers.
 */
export function buildContentDisposition(
  disposition: 'inline' | 'attachment',
  fileName: string,
): string {
  const asciiFallback =
    fileName
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\;]/g, '_')
      .trim() || 'download';
  const encodedUtf8 = encodeURIComponent(fileName).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`;
}

function assertActor(actor: Actor | null): asserts actor is Actor {
  if (!actor) {
    throw new DomainError('UNAUTHORIZED', 'Authentication is required.', 401);
  }
}

function assertFileConstraints(
  mimeType: string,
  size: number,
  buffer?: Buffer,
): AllowedMimeType {
  if (size > MAX_FILE_SIZE_BYTES) {
    throw new DomainError(
      'FILE_TOO_LARGE',
      'File exceeds the maximum allowed size of 5 MB.',
      413,
    );
  }
  if (size <= 0) {
    throw new DomainError(
      'INVALID_FILE_TYPE',
      'Uploaded file cannot be empty.',
      400,
    );
  }
  if (!isAllowedMimeType(mimeType)) {
    throw new DomainError(
      'INVALID_FILE_TYPE',
      'Only PDF, JPEG, PNG, and WebP files are allowed.',
      400,
    );
  }
  if (buffer) {
    if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
      throw new DomainError(
        'FILE_TOO_LARGE',
        'File exceeds the maximum allowed size of 5 MB.',
        413,
      );
    }
    if (buffer.byteLength <= 0 || !verifyMagicBytes(buffer, mimeType)) {
      throw new DomainError(
        'INVALID_FILE_TYPE',
        'File contents do not match the declared file type.',
        400,
      );
    }
  }
  return mimeType;
}

/**
 * Manages private patient lab report uploads, HMAC-signed short-lived upload/view links,
 * retention-policy expiry & purging, prescription photo capture, and mandatory view audit logs.
 */
export class ReportService {
  private readonly secret: string;

  constructor(
    private readonly store: DataStore,
    private readonly fileStore: FileStore,
    private readonly realtimeBus?: RealtimeBus,
    secret: string = process.env.MYCHAMBER_SIGNING_SECRET ??
      process.env.MYCHAMBER_AUTH_SECRET ??
      'mychamber-demo-local-secret',
    private readonly emailAdapter?: EmailAdapter,
  ) {
    this.secret = secret;
  }

  private signPayload(payload: object): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url',
    );
    const sig = createHmac('sha256', this.secret)
      .update(encoded)
      .digest('hex');
    return `${encoded}.${sig}`;
  }

  private verifyToken<T extends { exp: number }>(
    token: string,
    now: Date,
  ): T {
    if (!token || typeof token !== 'string') {
      throw new DomainError(
        'INVALID_SIGNED_TOKEN',
        'Signed token is missing or invalid.',
        401,
      );
    }
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0 || dotIdx === token.length - 1) {
      throw new DomainError(
        'INVALID_SIGNED_TOKEN',
        'Signed token format is invalid.',
        401,
      );
    }

    const encoded = token.slice(0, dotIdx);
    const providedSig = token.slice(dotIdx + 1);
    const expectedSig = createHmac('sha256', this.secret)
      .update(encoded)
      .digest('hex');

    const providedBuf = Buffer.from(providedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      providedBuf.length !== expectedBuf.length ||
      !timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw new DomainError(
        'INVALID_SIGNED_TOKEN',
        'Signed token signature verification failed.',
        401,
      );
    }

    let parsed: T;
    try {
      const decoded = Buffer.from(encoded, 'base64url').toString('utf8');
      parsed = JSON.parse(decoded) as T;
    } catch {
      throw new DomainError(
        'INVALID_SIGNED_TOKEN',
        'Signed token payload could not be decoded.',
        401,
      );
    }

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.exp !== 'number' ||
      now.getTime() > parsed.exp
    ) {
      throw new DomainError(
        'INVALID_SIGNED_TOKEN',
        'Signed token has expired.',
        401,
      );
    }

    return parsed;
  }

  signUploadToken(payload: SignedUploadPayload): string {
    return this.signPayload(payload);
  }

  signDownloadToken(payload: SignedDownloadPayload): string {
    return this.signPayload(payload);
  }

  async createSignedUpload(
    rawInput: CreateSignedUploadInput,
    options?: ReportServiceTimeOptions,
  ): Promise<{ uploadToken: string; expiresAt: string; uploadUrl: string }> {
    const parsed = CreateSignedUploadInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid upload request.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;
    const allowedMime = assertFileConstraints(input.mimeType, input.size);

    const state = await this.store.read();
    const appointment = state.appointments.find(
      (a) =>
        a.doctorId === input.doctorId &&
        a.trackingToken === input.bookingToken,
    );
    if (!appointment) {
      throw new DomainError(
        'APPOINTMENT_NOT_FOUND',
        'Booking with this tracking token was not found.',
        404,
      );
    }
    if (
      appointment.status === 'cancelled' ||
      appointment.status === 'no_show'
    ) {
      throw new DomainError(
        'APPOINTMENT_CLOSED',
        'Reports cannot be uploaded for a cancelled or no-show appointment.',
        409,
      );
    }

    const now = options?.now ?? new Date();
    const expMs = now.getTime() + UPLOAD_TOKEN_TTL_MS;
    const ext = ALLOWED_MIME_EXTENSIONS[allowedMime];
    const safeFileName = sanitizeDisplayFileName(input.fileName, 'report', ext);

    const uploadToken = this.signUploadToken({
      purpose: 'upload',
      doctorId: appointment.doctorId,
      appointmentId: appointment.id,
      patientId: appointment.patientId,
      bookingToken: appointment.trackingToken,
      fileName: safeFileName,
      mimeType: allowedMime,
      maxSize: MAX_FILE_SIZE_BYTES,
      exp: expMs,
    });

    return {
      uploadToken,
      expiresAt: new Date(expMs).toISOString(),
      uploadUrl: `/api/v1/public/uploads/${encodeURIComponent(uploadToken)}`,
    };
  }

  async uploadPatientReport(
    rawInput: UploadPatientReportInput,
    options?: ReportServiceTimeOptions,
  ): Promise<{ report: Report }> {
    const parsed = UploadPatientReportInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid report upload payload.',
        400,
      );
    }
    const { uploadToken, buffer } = parsed.data;
    const now = options?.now ?? new Date();

    const claims = this.verifyToken<SignedUploadPayload>(uploadToken, now);
    if (claims.purpose !== 'upload') {
      throw new DomainError(
        'INVALID_SIGNED_TOKEN',
        'Token is not valid for uploading.',
        401,
      );
    }

    const allowedMime = assertFileConstraints(
      claims.mimeType,
      buffer.byteLength,
      buffer,
    );
    const ext = ALLOWED_MIME_EXTENSIONS[allowedMime];
    const safeDoctorId = sanitizePathSegment(claims.doctorId);
    const storagePath = `${safeDoctorId}/reports/${randomUUID()}${ext}`;

    // Verify appointment exists before writing file to disk
    const snapshot = await this.store.read();
    const existingApt = snapshot.appointments.find(
      (a) =>
        a.id === claims.appointmentId &&
        a.doctorId === claims.doctorId &&
        a.trackingToken === claims.bookingToken,
    );
    if (!existingApt) {
      throw new DomainError(
        'APPOINTMENT_NOT_FOUND',
        'Appointment for this upload token was not found.',
        404,
      );
    }
    if (
      existingApt.status === 'cancelled' ||
      existingApt.status === 'no_show'
    ) {
      throw new DomainError(
        'APPOINTMENT_CLOSED',
        'Reports cannot be uploaded for a cancelled or no-show appointment.',
        409,
      );
    }

    const savedPath = await this.fileStore.save(storagePath, buffer);

    try {
      const result = await this.store.withTransaction((state) => {
        const apt = state.appointments.find(
          (a) =>
            a.id === claims.appointmentId &&
            a.doctorId === claims.doctorId &&
            a.trackingToken === claims.bookingToken,
        );
        if (!apt) {
          throw new DomainError(
            'APPOINTMENT_NOT_FOUND',
            'Appointment for this upload token was not found.',
            404,
          );
        }
        if (apt.status === 'cancelled' || apt.status === 'no_show') {
          throw new DomainError(
            'APPOINTMENT_CLOSED',
            'Reports cannot be uploaded for a cancelled or no-show appointment.',
            409,
          );
        }

        const createdAt = now.toISOString();
        const deleteAfter = new Date(
          now.getTime() + DEFAULT_RETENTION_DAYS * 24 * 60 * 60 * 1000,
        ).toISOString();

        const report = ReportSchema.parse({
          id: `rep-${randomUUID()}`,
          doctorId: claims.doctorId,
          appointmentId: apt.id,
          patientId: apt.patientId,
          storagePath: savedPath,
          fileName: sanitizeDisplayFileName(claims.fileName, 'report', ext),
          mimeType: allowedMime,
          size: buffer.byteLength,
          deleteAfter,
          createdAt,
        });

        state.reports.push(report);
        const doctor = state.doctors.find((d) => d.id === claims.doctorId);
        const chamber = state.chambers.find(
          (c) => c.id === apt.chamberId && c.doctorId === claims.doctorId,
        );
        const pendingEmail: SendEmailInput | null = doctor?.email
          ? {
              doctorId: claims.doctorId,
              appointmentId: apt.id,
              recipientEmail: doctor.email,
              subject: `New Lab Report Uploaded — Serial #${apt.serial}`,
              template: 'lab_report_uploaded',
              // PDPA 2026: Never attach medical files or include clinical complaints in email.
              message: `A new patient lab report has been uploaded for Serial #${apt.serial} (${chamber?.name.en ?? 'Chamber'}).\nFile: ${report.fileName} (${Math.max(1, Math.round(report.size / 1024))} KB)\n\nOpen the secure Doctor Dashboard to review the file with an audit-logged link.`,
              doctorName: doctor.name.en,
              actionUrl: '/panel/doctor',
              actionLabel: 'Review Report Securely',
              isDemo: doctor.isDemo,
            }
          : null;

        return {
          report,
          sessionId: apt.sessionId,
          chamberId: apt.chamberId,
          pendingEmail,
        };
      });

      if (result.pendingEmail && this.emailAdapter) {
        await this.emailAdapter.sendEmail(result.pendingEmail).catch(() => undefined);
      }

      this.realtimeBus?.publish(claims.doctorId, {
        type: 'session.updated',
        sessionId: result.sessionId,
        chamberId: result.chamberId,
        payload: {
          reportId: result.report.id,
          appointmentId: result.report.appointmentId,
        },
      });

      return { report: result.report };
    } catch (err) {
      await this.fileStore.remove(savedPath).catch(() => undefined);
      throw err;
    }
  }

  private assertReportViewPermission(
    state: Awaited<ReturnType<DataStore['read']>>,
    actor: Actor,
    report: Report,
  ): void {
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    if (actor.role === 'assistant') {
      if (!doctor.assistantPermissions.canViewReports) {
        throw new DomainError(
          'FORBIDDEN',
          'You do not have permission to view patient lab reports.',
          403,
        );
      }

      const appointment = state.appointments.find(
        (a) => a.id === report.appointmentId && a.doctorId === actor.doctorId,
      );
      if (!appointment || !actor.chamberIds.includes(appointment.chamberId)) {
        throw new DomainError(
          'FORBIDDEN_CHAMBER',
          'You do not have permission to view reports for this chamber.',
          403,
        );
      }
    }
  }

  async getSignedReportLink(
    actor: Actor | null,
    reportId: string,
    options?: ReportServiceTimeOptions,
  ): Promise<{ signedUrl: string; expiresAt: string; report: Report }> {
    assertActor(actor);

    const state = await this.store.read();
    const report = state.reports.find(
      (r) => r.id === reportId && r.doctorId === actor.doctorId,
    );
    if (!report) {
      throw new DomainError('REPORT_NOT_FOUND', 'Report not found.', 404);
    }

    this.assertReportViewPermission(state, actor, report);

    const now = options?.now ?? new Date();
    if (now.getTime() > Date.parse(report.deleteAfter)) {
      throw new DomainError(
        'REPORT_EXPIRED',
        'This report has expired under the 90-day retention policy.',
        410,
      );
    }

    const expMs = now.getTime() + DOWNLOAD_TOKEN_TTL_MS;
    const downloadToken = this.signDownloadToken({
      purpose: 'download',
      doctorId: actor.doctorId,
      reportId: report.id,
      actorId: actor.accountId,
      exp: expMs,
    });

    return {
      signedUrl: `/api/v1/panel/reports/${encodeURIComponent(report.id)}?token=${encodeURIComponent(downloadToken)}`,
      expiresAt: new Date(expMs).toISOString(),
      report,
    };
  }

  async readReportBySignedToken(
    reportId: string,
    token: string,
    actor: Actor | null,
    options?: ReportServiceTimeOptions,
  ): Promise<{
    buffer: Buffer;
    mimeType: string;
    fileName: string;
    report: Report;
  }> {
    assertActor(actor);

    const now = options?.now ?? new Date();
    const claims = this.verifyToken<SignedDownloadPayload>(token, now);
    if (
      claims.purpose !== 'download' ||
      claims.reportId !== reportId ||
      claims.doctorId !== actor.doctorId ||
      claims.actorId !== actor.accountId
    ) {
      throw new DomainError(
        'INVALID_SIGNED_TOKEN',
        'Signed report token does not match this report or actor.',
        401,
      );
    }

    const state = await this.store.read();
    const report = state.reports.find(
      (r) => r.id === reportId && r.doctorId === actor.doctorId,
    );
    if (!report) {
      throw new DomainError('REPORT_NOT_FOUND', 'Report not found.', 404);
    }

    this.assertReportViewPermission(state, actor, report);

    if (now.getTime() > Date.parse(report.deleteAfter)) {
      throw new DomainError(
        'REPORT_EXPIRED',
        'This report has expired under the 90-day retention policy.',
        410,
      );
    }

    const buffer = await this.fileStore.read(report.storagePath);

    await this.store.withTransaction((txState) => {
      txState.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'report_viewed',
          targetType: 'report',
          targetId: report.id,
          metadata: {
            appointmentId: report.appointmentId,
            patientId: report.patientId,
            fileName: report.fileName,
          },
          at: now.toISOString(),
        }),
      );
    });

    return {
      buffer,
      mimeType: report.mimeType,
      fileName: report.fileName,
      report,
    };
  }

  async uploadPrescriptionPhoto(
    actor: Actor | null,
    rawInput: UploadPrescriptionPhotoInput,
    options?: ReportServiceTimeOptions,
  ): Promise<{ visit: Visit; storagePath: string }> {
    assertActor(actor);

    const parsed = UploadPrescriptionPhotoInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid prescription upload.',
        400,
        { issues: parsed.error.issues },
      );
    }
    const input = parsed.data;
    const allowedMime = assertFileConstraints(
      input.mimeType,
      input.buffer.byteLength,
      input.buffer,
    );

    const snapshot = await this.store.read();
    const doctor = snapshot.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const appointment = snapshot.appointments.find(
      (a) => a.id === input.appointmentId && a.doctorId === actor.doctorId,
    );
    if (!appointment) {
      throw new DomainError(
        'APPOINTMENT_NOT_FOUND',
        'Appointment not found.',
        404,
      );
    }

    if (actor.role === 'assistant') {
      if (!actor.chamberIds.includes(appointment.chamberId)) {
        throw new DomainError(
          'FORBIDDEN_CHAMBER',
          'You do not have permission to capture prescriptions for this chamber.',
          403,
        );
      }
      if (!doctor.assistantPermissions.canCapturePrescription) {
        throw new DomainError(
          'FORBIDDEN',
          'You do not have permission to capture prescription photos.',
          403,
        );
      }
    }

    const ext = ALLOWED_MIME_EXTENSIONS[allowedMime];
    const safeDoctorId = sanitizePathSegment(actor.doctorId);
    const storagePath = `${safeDoctorId}/prescriptions/${randomUUID()}${ext}`;
    const savedPath = await this.fileStore.save(storagePath, input.buffer);
    const now = options?.now ?? new Date();
    const nowIso = now.toISOString();

    let replacedOldPath: string | undefined;

    try {
      const visit = await this.store.withTransaction((state) => {
        const apt = state.appointments.find(
          (a) => a.id === input.appointmentId && a.doctorId === actor.doctorId,
        );
        if (!apt) {
          throw new DomainError(
            'APPOINTMENT_NOT_FOUND',
            'Appointment not found.',
            404,
          );
        }

        const existing = state.visits.find(
          (v) =>
            v.doctorId === actor.doctorId && v.appointmentId === apt.id,
        );

        let targetVisit: Visit;
        if (existing) {
          replacedOldPath = existing.prescriptionPath;
          existing.prescriptionPath = savedPath;
          targetVisit = existing;
        } else {
          targetVisit = VisitSchema.parse({
            id: `vis-${randomUUID()}`,
            doctorId: actor.doctorId,
            chamberId: apt.chamberId,
            patientId: apt.patientId,
            appointmentId: apt.id,
            visitType: apt.visitType,
            prescriptionPath: savedPath,
            createdAt: nowIso,
          });
          state.visits.push(targetVisit);
        }

        state.auditLogs.push(
          AuditLogSchema.parse({
            id: `aud-${randomUUID()}`,
            doctorId: actor.doctorId,
            actorId: actor.accountId,
            actorRole: actor.role,
            action: 'prescription_captured',
            targetType: 'visit',
            targetId: targetVisit.id,
            metadata: {
              appointmentId: apt.id,
              patientId: apt.patientId,
              fileName: sanitizeDisplayFileName(
                input.fileName,
                'prescription',
                ext,
              ),
            },
            at: nowIso,
          }),
        );

        return targetVisit;
      });

      if (replacedOldPath && replacedOldPath !== savedPath) {
        await this.fileStore.remove(replacedOldPath).catch(() => undefined);
      }

      this.realtimeBus?.publish(actor.doctorId, {
        type: 'session.updated',
        sessionId: appointment.sessionId,
        chamberId: appointment.chamberId,
        payload: {
          visitId: visit.id,
          appointmentId: appointment.id,
        },
      });

      return { visit, storagePath: savedPath };
    } catch (err) {
      await this.fileStore.remove(savedPath).catch(() => undefined);
      throw err;
    }
  }

  async readPrescriptionPhoto(
    actor: Actor | null,
    visitId: string,
    options?: ReportServiceTimeOptions,
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    assertActor(actor);

    const state = await this.store.read();
    const doctor = state.doctors.find((d) => d.id === actor.doctorId);
    if (!doctor) {
      throw new DomainError('DOCTOR_NOT_FOUND', 'Doctor profile not found.', 404);
    }

    const visit = state.visits.find(
      (v) => v.id === visitId && v.doctorId === actor.doctorId,
    );
    if (!visit || !visit.prescriptionPath) {
      throw new DomainError(
        'PRESCRIPTION_NOT_FOUND',
        'Prescription photo not found for this visit.',
        404,
      );
    }

    if (actor.role === 'assistant') {
      if (!actor.chamberIds.includes(visit.chamberId)) {
        throw new DomainError(
          'FORBIDDEN_CHAMBER',
          'You do not have permission to view prescriptions for this chamber.',
          403,
        );
      }
      if (
        !doctor.assistantPermissions.canViewReports &&
        !doctor.assistantPermissions.canCapturePrescription
      ) {
        throw new DomainError(
          'FORBIDDEN',
          'You do not have permission to view prescription photos.',
          403,
        );
      }
    }

    const buffer = await this.fileStore.read(visit.prescriptionPath);
    const ext = path.posix.extname(visit.prescriptionPath).toLowerCase();
    const mimeType = EXTENSION_TO_MIME[ext] ?? 'application/octet-stream';
    const fileName = `prescription-${visit.id}${ext || '.jpg'}`;
    const now = options?.now ?? new Date();

    await this.store.withTransaction((txState) => {
      txState.auditLogs.push(
        AuditLogSchema.parse({
          id: `aud-${randomUUID()}`,
          doctorId: actor.doctorId,
          actorId: actor.accountId,
          actorRole: actor.role,
          action: 'prescription_viewed',
          targetType: 'visit',
          targetId: visit.id,
          metadata: {
            appointmentId: visit.appointmentId,
            patientId: visit.patientId,
          },
          at: now.toISOString(),
        }),
      );
    });

    return { buffer, mimeType, fileName };
  }

  async purgeExpiredReports(
    now: Date = new Date(),
  ): Promise<{ deletedCount: number }> {
    const expiredPaths: string[] = [];

    const deletedCount = await this.store.withTransaction((state) => {
      const kept: Report[] = [];
      for (const report of state.reports) {
        if (now.getTime() > Date.parse(report.deleteAfter)) {
          expiredPaths.push(report.storagePath);
        } else {
          kept.push(report);
        }
      }
      const removedCount = state.reports.length - kept.length;
      state.reports = kept;
      return removedCount;
    });

    await Promise.all(
      expiredPaths.map((storagePath) =>
        this.fileStore.remove(storagePath).catch(() => undefined),
      ),
    );

    return { deletedCount };
  }

  /**
   * Alias for `purgeExpiredReports(now)` for scheduled retention cleanup jobs.
   */
  async purgeExpired(now: Date = new Date()): Promise<{ deletedCount: number }> {
    return this.purgeExpiredReports(now);
  }
}

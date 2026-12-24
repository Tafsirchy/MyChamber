// @vitest-environment node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it } from 'vitest';
import { POST as postSignUpload } from '@/app/api/v1/public/uploads/sign/route';
import { PUT as putSignedUpload } from '@/app/api/v1/public/uploads/[uploadToken]/route';
import { GET as getPanelReport } from '@/app/api/v1/panel/reports/[id]/route';
import { POST as postPrescription } from '@/app/api/v1/panel/prescriptions/route';
import { GET as getPrescription } from '@/app/api/v1/panel/prescriptions/[visitId]/route';
import { LocalFileStore } from '../adapters/local-file-store';
import { createServerContext } from '../context';
import {
  DEMO_ALSHIFA_CHAMBER_ID,
  DEMO_DOCTOR_ID,
} from '../seed/demo-seed';
import { MAX_FILE_SIZE_BYTES } from './report-service';

const tempDirs: string[] = [];

async function createIsolatedReportContext() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mychamber-reports-'));
  tempDirs.push(dir);
  const dbPath = path.join(dir, 'db.json');
  const uploadsDir = path.join(dir, 'uploads');
  const ctx = createServerContext(dbPath, uploadsDir);
  return { ctx, dir, dbPath, uploadsDir };
}

function makePdfBuffer(label = 'Demo Lab Report'): Buffer {
  return Buffer.from(`%PDF-1.4\n% ${label}\n1 0 obj <<>> endobj\n%%EOF`, 'utf8');
}

function makeJpegBuffer(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
}

function makePngBuffer(): Buffer {
  return Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
}

function makeWebpBuffer(): Buffer {
  return Buffer.from([
    0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    0x56, 0x50, 0x38, 0x20,
  ]);
}

async function getActors(ctx: ReturnType<typeof createServerContext>) {
  const doctor = (await ctx.authAdapter.getActorFromCookie(
    ctx.authAdapter.createSessionCookie('doctor'),
  ))!;
  const assistantAlshifa = (await ctx.authAdapter.getActorFromCookie(
    ctx.authAdapter.createSessionCookie('assistant-alshifa'),
  ))!;
  const assistantCareplus = (await ctx.authAdapter.getActorFromCookie(
    ctx.authAdapter.createSessionCookie('assistant-careplus'),
  ))!;
  return { doctor, assistantAlshifa, assistantCareplus };
}

async function getSeededAlshifaAppointment(
  ctx: ReturnType<typeof createServerContext>,
) {
  const state = await ctx.store.read();
  const appointment = state.appointments.find(
    (a) =>
      a.doctorId === DEMO_DOCTOR_ID &&
      a.chamberId === DEMO_ALSHIFA_CHAMBER_ID &&
      a.status !== 'cancelled' &&
      a.status !== 'no_show',
  );
  if (!appointment) {
    throw new Error('Expected seeded Al-Shifa appointment');
  }
  return appointment;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );
});

describe('ReportService & LocalFileStore (Task 12)', () => {
  it('rejects files > 5 MB (413 FILE_TOO_LARGE), unsupported MIME types / mismatched magic bytes (400 INVALID_FILE_TYPE), and path traversal', async () => {
    const { ctx, uploadsDir } = await createIsolatedReportContext();
    const appointment = await getSeededAlshifaAppointment(ctx);

    // 1. Oversized declared upload (> 5 MB)
    await expect(
      ctx.reportService.createSignedUpload({
        doctorId: DEMO_DOCTOR_ID,
        bookingToken: appointment.trackingToken,
        fileName: 'huge-scan.pdf',
        mimeType: 'application/pdf',
        size: MAX_FILE_SIZE_BYTES + 1,
      }),
    ).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
      status: 413,
    });

    // 2. Unsupported MIME type at sign stage
    await expect(
      ctx.reportService.createSignedUpload({
        doctorId: DEMO_DOCTOR_ID,
        bookingToken: appointment.trackingToken,
        fileName: 'malware.exe',
        mimeType: 'application/x-msdownload',
        size: 1024,
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_FILE_TYPE',
      status: 400,
    });

    // 3. Valid sign for PDF, then upload oversized actual buffer
    const signedPdf = await ctx.reportService.createSignedUpload({
      doctorId: DEMO_DOCTOR_ID,
      bookingToken: appointment.trackingToken,
      fileName: 'blood-test.pdf',
      mimeType: 'application/pdf',
      size: 2048,
    });

    const oversizedBuffer = Buffer.concat([
      makePdfBuffer(),
      Buffer.alloc(MAX_FILE_SIZE_BYTES + 10, 0x20),
    ]);
    await expect(
      ctx.reportService.uploadPatientReport({
        uploadToken: signedPdf.uploadToken,
        buffer: oversizedBuffer,
      }),
    ).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
      status: 413,
    });

    // 4. Spoofed file bytes (plain text pretending to be PDF, or PNG pretending to be PDF)
    await expect(
      ctx.reportService.uploadPatientReport({
        uploadToken: signedPdf.uploadToken,
        buffer: Buffer.from('not really a pdf document', 'utf8'),
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_FILE_TYPE',
      status: 400,
    });

    await expect(
      ctx.reportService.uploadPatientReport({
        uploadToken: signedPdf.uploadToken,
        buffer: makePngBuffer(),
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_FILE_TYPE',
      status: 400,
    });

    // 5. Path traversal prevention on LocalFileStore
    const fileStore = new LocalFileStore(uploadsDir);
    await expect(
      fileStore.save('../escape.pdf', makePdfBuffer()),
    ).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      fileStore.read('../../package.json'),
    ).rejects.toMatchObject({
      status: 400,
    });
  });

  it('rejects tampered or expired HMAC signed upload and download tokens (401 INVALID_SIGNED_TOKEN)', async () => {
    const { ctx } = await createIsolatedReportContext();
    const { doctor } = await getActors(ctx);
    const appointment = await getSeededAlshifaAppointment(ctx);

    const t0 = new Date('2026-12-24T10:00:00.000Z');
    const signedUpload = await ctx.reportService.createSignedUpload(
      {
        doctorId: DEMO_DOCTOR_ID,
        bookingToken: appointment.trackingToken,
        fileName: 'cbc.pdf',
        mimeType: 'application/pdf',
        size: makePdfBuffer().byteLength,
      },
      { now: t0 },
    );

    // Tampered upload token
    const tamperedUploadToken = `${signedUpload.uploadToken.slice(0, -4)}dead`;
    await expect(
      ctx.reportService.uploadPatientReport(
        { uploadToken: tamperedUploadToken, buffer: makePdfBuffer() },
        { now: t0 },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_SIGNED_TOKEN',
      status: 401,
    });

    // Expired upload token (> 10 minutes later)
    const after11Min = new Date(t0.getTime() + 11 * 60 * 1000);
    await expect(
      ctx.reportService.uploadPatientReport(
        { uploadToken: signedUpload.uploadToken, buffer: makePdfBuffer() },
        { now: after11Min },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_SIGNED_TOKEN',
      status: 401,
    });

    // Upload within TTL succeeds
    const { report } = await ctx.reportService.uploadPatientReport(
      { uploadToken: signedUpload.uploadToken, buffer: makePdfBuffer() },
      { now: new Date(t0.getTime() + 60 * 1000) },
    );

    const signedView = await ctx.reportService.getSignedReportLink(
      doctor,
      report.id,
      { now: new Date(t0.getTime() + 2 * 60 * 1000) },
    );
    const parsedUrl = new URL(signedView.signedUrl, 'http://localhost');
    const downloadToken = parsedUrl.searchParams.get('token') ?? '';
    expect(downloadToken.length).toBeGreaterThan(10);

    // Tampered download token
    const tamperedDownloadToken = `${downloadToken.slice(0, -4)}beef`;
    await expect(
      ctx.reportService.readReportBySignedToken(
        report.id,
        tamperedDownloadToken,
        doctor,
        { now: new Date(t0.getTime() + 2 * 60 * 1000) },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_SIGNED_TOKEN',
      status: 401,
    });

    // Expired download token (> 5 minutes later)
    await expect(
      ctx.reportService.readReportBySignedToken(
        report.id,
        downloadToken,
        doctor,
        { now: new Date(t0.getTime() + 8 * 60 * 1000) },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_SIGNED_TOKEN',
      status: 401,
    });
  });

  it('persists private patient report with deleteAfter, stores bytes via LocalFileStore, and logs report_viewed AuditLog on signed read', async () => {
    const { ctx, uploadsDir } = await createIsolatedReportContext();
    const { doctor } = await getActors(ctx);
    const appointment = await getSeededAlshifaAppointment(ctx);

    const payloadBytes = makePdfBuffer('HbA1c 6.4%');
    const now = new Date('2026-12-24T12:00:00.000Z');

    const signed = await ctx.reportService.createSignedUpload(
      {
        doctorId: DEMO_DOCTOR_ID,
        bookingToken: appointment.trackingToken,
        fileName: '../../HbA1c Report.pdf',
        mimeType: 'application/pdf',
        size: payloadBytes.byteLength,
      },
      { now },
    );

    expect(signed.uploadUrl).toContain('/api/v1/public/uploads/');

    const { report } = await ctx.reportService.uploadPatientReport(
      { uploadToken: signed.uploadToken, buffer: payloadBytes },
      { now },
    );

    expect(report.doctorId).toBe(DEMO_DOCTOR_ID);
    expect(report.appointmentId).toBe(appointment.id);
    expect(report.patientId).toBe(appointment.patientId);
    expect(report.fileName).toBe('HbA1c Report.pdf');
    expect(report.mimeType).toBe('application/pdf');
    expect(report.size).toBe(payloadBytes.byteLength);
    expect(report.storagePath).toMatch(
      new RegExp(`^${DEMO_DOCTOR_ID}/reports/[0-9a-f-]+\\.pdf$`),
    );

    // Verify 90-day retention policy
    const diffDays = Math.round(
      (Date.parse(report.deleteAfter) - now.getTime()) / (24 * 60 * 60 * 1000),
    );
    expect(diffDays).toBe(90);

    // Verify private storage location under uploadsDir (never public/)
    const storedFileOnDisk = await fs.readFile(
      path.join(uploadsDir, report.storagePath),
    );
    expect(storedFileOnDisk.equals(payloadBytes)).toBe(true);

    // Signed view & audit log check
    const signedLink = await ctx.reportService.getSignedReportLink(
      doctor,
      report.id,
      { now },
    );
    const viewToken = new URL(signedLink.signedUrl, 'http://localhost').searchParams.get(
      'token',
    )!;

    const readResult = await ctx.reportService.readReportBySignedToken(
      report.id,
      viewToken,
      doctor,
      { now },
    );

    expect(readResult.buffer.equals(payloadBytes)).toBe(true);
    expect(readResult.mimeType).toBe('application/pdf');
    expect(readResult.fileName).toBe('HbA1c Report.pdf');

    const stateAfter = await ctx.store.read();
    const viewLog = stateAfter.auditLogs.find(
      (log) =>
        log.action === 'report_viewed' &&
        log.targetId === report.id &&
        log.actorId === doctor.accountId &&
        log.actorRole === 'doctor',
    );
    expect(viewLog).toBeDefined();

    // Also verify all other supported image magic bytes (JPEG, PNG, WebP) succeed
    for (const sample of [
      { fileName: 'ecg.jpg', mimeType: 'image/jpeg', buffer: makeJpegBuffer() },
      { fileName: 'xray.png', mimeType: 'image/png', buffer: makePngBuffer() },
      { fileName: 'scan.webp', mimeType: 'image/webp', buffer: makeWebpBuffer() },
    ]) {
      const s = await ctx.reportService.createSignedUpload({
        doctorId: DEMO_DOCTOR_ID,
        bookingToken: appointment.trackingToken,
        fileName: sample.fileName,
        mimeType: sample.mimeType,
        size: sample.buffer.byteLength,
      });
      const uploaded = await ctx.reportService.uploadPatientReport({
        uploadToken: s.uploadToken,
        buffer: sample.buffer,
      });
      expect(uploaded.report.mimeType).toBe(sample.mimeType);
    }
  });

  it('enforces assistant canViewReports (403 FORBIDDEN), chamber scope (403 FORBIDDEN_CHAMBER), and report retention expiry (410 REPORT_EXPIRED + purgeExpiredReports)', async () => {
    const { ctx } = await createIsolatedReportContext();
    const { doctor, assistantAlshifa, assistantCareplus } = await getActors(ctx);
    const appointment = await getSeededAlshifaAppointment(ctx);

    const uploadTime = new Date('2026-01-01T10:00:00.000Z');
    const signed = await ctx.reportService.createSignedUpload(
      {
        doctorId: DEMO_DOCTOR_ID,
        bookingToken: appointment.trackingToken,
        fileName: 'lipid-profile.pdf',
        mimeType: 'application/pdf',
        size: makePdfBuffer().byteLength,
      },
      { now: uploadTime },
    );
    const { report } = await ctx.reportService.uploadPatientReport(
      { uploadToken: signed.uploadToken, buffer: makePdfBuffer() },
      { now: uploadTime },
    );

    // Default seed has canViewReports: false -> Al-Shifa assistant gets 403 FORBIDDEN
    await expect(
      ctx.reportService.getSignedReportLink(assistantAlshifa, report.id, {
        now: uploadTime,
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });

    // Enable canViewReports for assistants
    await ctx.contentService.updateSettings(doctor, {
      assistantPermissions: { canViewReports: true },
    });

    // Assistant from ANOTHER chamber (CarePlus) gets 403 FORBIDDEN_CHAMBER
    await expect(
      ctx.reportService.getSignedReportLink(assistantCareplus, report.id, {
        now: uploadTime,
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN_CHAMBER',
      status: 403,
    });

    // Assistant from the SAME chamber (Al-Shifa) can now get signed link and read
    const assistantLink = await ctx.reportService.getSignedReportLink(
      assistantAlshifa,
      report.id,
      { now: uploadTime },
    );
    const assistantToken = new URL(
      assistantLink.signedUrl,
      'http://localhost',
    ).searchParams.get('token')!;
    const assistantRead = await ctx.reportService.readReportBySignedToken(
      report.id,
      assistantToken,
      assistantAlshifa,
      { now: uploadTime },
    );
    expect(assistantRead.buffer.equals(makePdfBuffer())).toBe(true);

    // Past deleteAfter (91 days later) -> returns 410 REPORT_EXPIRED
    const afterExpiry = new Date(
      uploadTime.getTime() + 91 * 24 * 60 * 60 * 1000,
    );
    await expect(
      ctx.reportService.getSignedReportLink(doctor, report.id, {
        now: afterExpiry,
      }),
    ).rejects.toMatchObject({
      code: 'REPORT_EXPIRED',
      status: 410,
    });

    // Also direct read with a freshly signed token (if somehow obtained before expiry) past deleteAfter returns 410
    const beforeExpiryLink = await ctx.reportService.getSignedReportLink(
      doctor,
      report.id,
      { now: new Date(Date.parse(report.deleteAfter) - 1000) },
    );
    const beforeExpiryToken = new URL(
      beforeExpiryLink.signedUrl,
      'http://localhost',
    ).searchParams.get('token')!;
    await expect(
      ctx.reportService.readReportBySignedToken(
        report.id,
        beforeExpiryToken,
        doctor,
        { now: new Date(Date.parse(report.deleteAfter) + 1000) },
      ),
    ).rejects.toMatchObject({
      code: 'REPORT_EXPIRED',
      status: 410,
    });

    // purgeExpiredReports removes the DB record and stored file
    expect(await ctx.fileStore.exists(report.storagePath)).toBe(true);
    const purged = await ctx.reportService.purgeExpiredReports(afterExpiry);
    expect(purged.deletedCount).toBe(1);
    expect(await ctx.fileStore.exists(report.storagePath)).toBe(false);

    const stateAfterPurge = await ctx.store.read();
    expect(stateAfterPurge.reports.find((r) => r.id === report.id)).toBeUndefined();
  });

  it('enforces canCapturePrescription & chamber scope on uploadPrescriptionPhoto, updates Visit.prescriptionPath, and logs prescription_viewed on readPrescriptionPhoto', async () => {
    const { ctx } = await createIsolatedReportContext();
    const { doctor, assistantAlshifa, assistantCareplus } = await getActors(ctx);
    const appointment = await getSeededAlshifaAppointment(ctx);

    const rxImage = makeJpegBuffer();

    // 1. Assistant from another chamber gets 403 FORBIDDEN_CHAMBER
    await expect(
      ctx.reportService.uploadPrescriptionPhoto(assistantCareplus, {
        appointmentId: appointment.id,
        fileName: 'rx.jpg',
        mimeType: 'image/jpeg',
        buffer: rxImage,
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN_CHAMBER',
      status: 403,
    });

    // 2. Disable canCapturePrescription -> Al-Shifa assistant gets 403 FORBIDDEN
    await ctx.contentService.updateSettings(doctor, {
      assistantPermissions: { canCapturePrescription: false },
    });
    await expect(
      ctx.reportService.uploadPrescriptionPhoto(assistantAlshifa, {
        appointmentId: appointment.id,
        fileName: 'rx.jpg',
        mimeType: 'image/jpeg',
        buffer: rxImage,
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });

    // 3. Re-enable canCapturePrescription -> Al-Shifa assistant succeeds
    await ctx.contentService.updateSettings(doctor, {
      assistantPermissions: { canCapturePrescription: true },
    });

    // Invalid magic bytes rejected
    await expect(
      ctx.reportService.uploadPrescriptionPhoto(assistantAlshifa, {
        appointmentId: appointment.id,
        fileName: 'fake.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from('fake image bytes', 'utf8'),
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_FILE_TYPE',
      status: 400,
    });

    const captured = await ctx.reportService.uploadPrescriptionPhoto(
      assistantAlshifa,
      {
        appointmentId: appointment.id,
        fileName: 'rx-serial-1.jpg',
        mimeType: 'image/jpeg',
        buffer: rxImage,
      },
    );

    expect(captured.visit.appointmentId).toBe(appointment.id);
    expect(captured.visit.prescriptionPath).toBe(captured.storagePath);
    expect(captured.storagePath).toMatch(
      new RegExp(`^${DEMO_DOCTOR_ID}/prescriptions/[0-9a-f-]+\\.jpg$`),
    );

    // 4. Other chamber assistant cannot read prescription photo
    await expect(
      ctx.reportService.readPrescriptionPhoto(
        assistantCareplus,
        captured.visit.id,
      ),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN_CHAMBER',
      status: 403,
    });

    // 5. Doctor reads prescription photo -> exact bytes + prescription_viewed AuditLog
    const rxRead = await ctx.reportService.readPrescriptionPhoto(
      doctor,
      captured.visit.id,
    );
    expect(rxRead.buffer.equals(rxImage)).toBe(true);
    expect(rxRead.mimeType).toBe('image/jpeg');

    const stateAfter = await ctx.store.read();
    const rxAudit = stateAfter.auditLogs.find(
      (log) =>
        log.action === 'prescription_viewed' &&
        log.targetId === captured.visit.id &&
        log.actorId === doctor.accountId,
    );
    expect(rxAudit).toBeDefined();
  });

  it('wires public signed upload, panel signed report viewing, and panel prescription HTTP routes end-to-end', async () => {
    const { ctx } = await createIsolatedReportContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      const appointment = await getSeededAlshifaAppointment(ctx);
      const doctorCookie = `mychamber_session=${ctx.authAdapter.createSessionCookie('doctor')}`;
      const pdfBytes = makePdfBuffer('HTTP Route Report');

      // 1. POST /api/v1/public/uploads/sign
      const signRes = await postSignUpload(
        new NextRequest('http://localhost/api/v1/public/uploads/sign', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            bookingToken: appointment.trackingToken,
            fileName: 'cbc-route.pdf',
            mimeType: 'application/pdf',
            size: pdfBytes.byteLength,
          }),
        }),
      );
      expect(signRes.status).toBe(201);
      const signBody = (await signRes.json()) as {
        uploadToken: string;
        uploadUrl: string;
        expiresAt: string;
      };

      // 2. PUT /api/v1/public/uploads/[uploadToken]
      const uploadRes = await putSignedUpload(
        new NextRequest(`http://localhost${signBody.uploadUrl}`, {
          method: 'PUT',
          headers: { 'content-type': 'application/pdf' },
          body: new Uint8Array(pdfBytes),
        }),
        { params: Promise.resolve({ uploadToken: signBody.uploadToken }) },
      );
      expect(uploadRes.status).toBe(201);
      const uploadBody = (await uploadRes.json()) as {
        report: { id: string; fileName: string };
      };
      expect(uploadBody.report.fileName).toBe('cbc-route.pdf');

      // 3. GET /api/v1/panel/reports/[id] (get signed view link)
      const linkRes = await getPanelReport(
        new NextRequest(
          `http://localhost/api/v1/panel/reports/${uploadBody.report.id}`,
          { headers: { cookie: doctorCookie } },
        ),
        { params: Promise.resolve({ id: uploadBody.report.id }) },
      );
      expect(linkRes.status).toBe(200);
      const linkBody = (await linkRes.json()) as { signedUrl: string };

      // 4. GET /api/v1/panel/reports/[id]?token=... (stream file & log audit)
      const fileRes = await getPanelReport(
        new NextRequest(`http://localhost${linkBody.signedUrl}`, {
          headers: { cookie: doctorCookie },
        }),
        { params: Promise.resolve({ id: uploadBody.report.id }) },
      );
      expect(fileRes.status).toBe(200);
      expect(fileRes.headers.get('content-type')).toBe('application/pdf');
      const streamed = Buffer.from(await fileRes.arrayBuffer());
      expect(streamed.equals(pdfBytes)).toBe(true);

      // 5. POST /api/v1/panel/prescriptions (multipart upload)
      const rxPng = makePngBuffer();
      const formData = new FormData();
      formData.append('appointmentId', appointment.id);
      formData.append(
        'file',
        new File([new Uint8Array(rxPng)], 'prescription.png', {
          type: 'image/png',
        }),
      );
      const rxPostRes = await postPrescription(
        new NextRequest('http://localhost/api/v1/panel/prescriptions', {
          method: 'POST',
          headers: { cookie: doctorCookie },
          body: formData,
        }),
      );
      expect(rxPostRes.status).toBe(201);
      const rxPostBody = (await rxPostRes.json()) as {
        visit: { id: string; prescriptionPath: string };
      };
      expect(rxPostBody.visit.prescriptionPath).toBeTruthy();

      // 6. GET /api/v1/panel/prescriptions/[visitId]
      const rxGetRes = await getPrescription(
        new NextRequest(
          `http://localhost/api/v1/panel/prescriptions/${rxPostBody.visit.id}`,
          { headers: { cookie: doctorCookie } },
        ),
        { params: Promise.resolve({ visitId: rxPostBody.visit.id }) },
      );
      expect(rxGetRes.status).toBe(200);
      expect(rxGetRes.headers.get('content-type')).toBe('image/png');
      const rxStreamed = Buffer.from(await rxGetRes.arrayBuffer());
      expect(rxStreamed.equals(rxPng)).toBe(true);

      // Unauthenticated request rejected with 401
      const unauthRes = await getPanelReport(
        new NextRequest(
          `http://localhost/api/v1/panel/reports/${uploadBody.report.id}`,
        ),
        { params: Promise.resolve({ id: uploadBody.report.id }) },
      );
      expect(unauthRes.status).toBe(401);
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });

  it('streams reports with Bangla filenames using RFC 5987 Content-Disposition and returns 401 on malformed percent-encoded uploadToken', async () => {
    const { ctx } = await createIsolatedReportContext();
    const prevCtx = globalThis.__mychamberFullServerContext;
    globalThis.__mychamberFullServerContext = ctx;

    try {
      const appointment = await getSeededAlshifaAppointment(ctx);
      const doctorCookie = `mychamber_session=${ctx.authAdapter.createSessionCookie('doctor')}`;
      const pdfBytes = makePdfBuffer('Bangla Filename Report');
      const banglaFileName = 'রক্তের-রিপোর্ট.pdf';

      // 1. Upload report with Bangla filename
      const signRes = await postSignUpload(
        new NextRequest('http://localhost/api/v1/public/uploads/sign', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            bookingToken: appointment.trackingToken,
            fileName: banglaFileName,
            mimeType: 'application/pdf',
            size: pdfBytes.byteLength,
          }),
        }),
      );
      expect(signRes.status).toBe(201);
      const signBody = (await signRes.json()) as {
        uploadToken: string;
        uploadUrl: string;
      };

      const uploadRes = await putSignedUpload(
        new NextRequest(`http://localhost${signBody.uploadUrl}`, {
          method: 'PUT',
          headers: { 'content-type': 'application/pdf' },
          body: new Uint8Array(pdfBytes),
        }),
        { params: Promise.resolve({ uploadToken: signBody.uploadToken }) },
      );
      expect(uploadRes.status).toBe(201);
      const uploadBody = (await uploadRes.json()) as {
        report: { id: string; fileName: string };
      };
      expect(uploadBody.report.fileName).toBe(banglaFileName);

      // 2. Get signed link and stream Bangla-named report without ByteString 500
      const linkRes = await getPanelReport(
        new NextRequest(
          `http://localhost/api/v1/panel/reports/${uploadBody.report.id}`,
          { headers: { cookie: doctorCookie } },
        ),
        { params: Promise.resolve({ id: uploadBody.report.id }) },
      );
      expect(linkRes.status).toBe(200);
      const linkBody = (await linkRes.json()) as { signedUrl: string };

      const streamRes = await getPanelReport(
        new NextRequest(`http://localhost${linkBody.signedUrl}`, {
          headers: { cookie: doctorCookie },
        }),
        { params: Promise.resolve({ id: uploadBody.report.id }) },
      );
      expect(streamRes.status).toBe(200);
      const contentDisposition = streamRes.headers.get('content-disposition') ?? '';
      expect(contentDisposition).toContain('inline; filename="');
      expect(contentDisposition).toContain(
        `filename*=UTF-8''${encodeURIComponent(banglaFileName)}`,
      );
      const streamed = Buffer.from(await streamRes.arrayBuffer());
      expect(streamed.equals(pdfBytes)).toBe(true);

      // 3. Malformed percent-encoding in uploadToken returns 401 INVALID_SIGNED_TOKEN instead of 500
      const malformedRes = await putSignedUpload(
        new NextRequest('http://localhost/api/v1/public/uploads/%E0%A4%A', {
          method: 'PUT',
          headers: { 'content-type': 'application/pdf' },
          body: new Uint8Array(pdfBytes),
        }),
        { params: Promise.resolve({ uploadToken: '%E0%A4%A' }) },
      );
      expect(malformedRes.status).toBe(401);
      const malformedBody = (await malformedRes.json()) as {
        error: { code: string };
      };
      expect(malformedBody.error.code).toBe('INVALID_SIGNED_TOKEN');
    } finally {
      globalThis.__mychamberFullServerContext = prevCtx;
    }
  });
});

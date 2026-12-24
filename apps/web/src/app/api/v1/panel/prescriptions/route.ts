import { NextRequest, NextResponse } from 'next/server';
import {
  DomainError,
  getServerContext,
  handleApiError,
  requireActor,
} from '@/server/context';
import { MAX_FILE_SIZE_BYTES } from '@/server/services/report-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);

    const contentType = (req.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.includes('multipart/form-data')) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Prescription photo upload must use multipart/form-data.',
        400,
      );
    }

    const formData = await req.formData();
    const appointmentId = formData.get('appointmentId');
    const file = formData.get('file');

    if (typeof appointmentId !== 'string' || !appointmentId.trim()) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'appointmentId is required.',
        400,
      );
    }

    if (!(file instanceof Blob)) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Prescription photo file is required.',
        400,
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new DomainError(
        'FILE_TOO_LARGE',
        'File exceeds the maximum allowed size of 5 MB.',
        413,
      );
    }

    const fileName =
      'name' in file && typeof file.name === 'string' && file.name.trim()
        ? file.name
        : 'prescription.jpg';
    const mimeType = file.type || 'application/octet-stream';
    const buffer = Buffer.from(await file.arrayBuffer());

    const result = await ctx.reportService.uploadPrescriptionPhoto(actor, {
      appointmentId: appointmentId.trim(),
      fileName,
      mimeType,
      buffer,
    });

    return NextResponse.json(
      {
        visit: result.visit,
        storagePath: result.storagePath,
        viewUrl: `/api/v1/panel/prescriptions/${encodeURIComponent(result.visit.id)}`,
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}

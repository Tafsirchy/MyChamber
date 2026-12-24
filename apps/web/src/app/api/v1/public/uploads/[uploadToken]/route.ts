import { NextRequest, NextResponse } from 'next/server';
import {
  DomainError,
  getServerContext,
  handleApiError,
} from '@/server/context';
import { MAX_FILE_SIZE_BYTES } from '@/server/services/report-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function extractUploadedBuffer(req: NextRequest): Promise<Buffer> {
  const contentType = (req.headers.get('content-type') ?? '').toLowerCase();
  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    const maxEnvelope = contentType.includes('multipart/form-data')
      ? MAX_FILE_SIZE_BYTES + 128 * 1024
      : MAX_FILE_SIZE_BYTES;
    if (Number.isFinite(declaredLength) && declaredLength > maxEnvelope) {
      throw new DomainError(
        'FILE_TOO_LARGE',
        'File exceeds the maximum allowed size of 5 MB.',
        413,
      );
    }
  }

  if (contentType.includes('multipart/form-data')) {
    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof Blob)) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'A file field is required in multipart upload.',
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
    return Buffer.from(await file.arrayBuffer());
  }

  const raw = await req.arrayBuffer();
  return Buffer.from(raw);
}

async function handleUpload(
  req: NextRequest,
  context: { params: Promise<{ uploadToken: string }> },
) {
  try {
    const { uploadToken } = await context.params;
    const ctx = getServerContext();
    const buffer = await extractUploadedBuffer(req);
    const result = await ctx.reportService.uploadPatientReport({
      uploadToken,
      buffer,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ uploadToken: string }> },
) {
  return handleUpload(req, context);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ uploadToken: string }> },
) {
  return handleUpload(req, context);
}

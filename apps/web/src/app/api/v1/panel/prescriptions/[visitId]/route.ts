import { NextRequest, NextResponse } from 'next/server';
import {
  getServerContext,
  handleApiError,
  requireActor,
} from '@/server/context';
import { buildContentDisposition } from '@/server/services/report-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ visitId: string }> },
) {
  try {
    const { visitId } = await context.params;
    const ctx = getServerContext();
    const actor = await requireActor(req, ctx);

    const { buffer, mimeType, fileName } =
      await ctx.reportService.readPrescriptionPhoto(actor, visitId);
    const isDownload = req.nextUrl.searchParams.get('download') === '1';
    const disposition = isDownload ? 'attachment' : 'inline';

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(buffer.byteLength),
        'Content-Disposition': buildContentDisposition(disposition, fileName),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

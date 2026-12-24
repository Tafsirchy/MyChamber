import { NextResponse } from 'next/server';
import { handleApiError } from '@/server/context';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function escapeVCardValue(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('\r\n', '\\n')
    .replaceAll('\n', '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;');
}

export async function GET() {
  try {
    const siteData = await loadDemoPublicSiteData();
    const { doctor, chambers } = siteData;
    const primaryChamber = chambers[0];

    const orgName = primaryChamber?.name.en ?? 'MyChamber Clinic';
    const addressLine = primaryChamber?.address.en ?? 'Dhaka';
    const areaLine = primaryChamber?.area.en ?? 'Dhaka';

    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${escapeVCardValue(doctor.name.en)}`,
      `TITLE:${escapeVCardValue(doctor.specialty.en)}`,
      `ORG:${escapeVCardValue(orgName)}`,
      `TEL;TYPE=WORK,VOICE:${escapeVCardValue(doctor.phone)}`,
      ...(doctor.email
        ? [`EMAIL;TYPE=WORK:${escapeVCardValue(doctor.email)}`]
        : []),
      `ADR;TYPE=WORK:;;${escapeVCardValue(addressLine)};${escapeVCardValue(areaLine)};;;Bangladesh`,
      `NOTE:${escapeVCardValue(`DEMO PROFILE — BMDC ${doctor.bmdcNo} — ${doctor.degrees.en}`)}`,
      'END:VCARD',
      '',
    ];

    return new NextResponse(lines.join('\r\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/vcard; charset=utf-8',
        'Content-Disposition': `attachment; filename="${doctor.slug}.vcf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

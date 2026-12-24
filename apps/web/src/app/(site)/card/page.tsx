import type { Metadata } from 'next';
import { headers } from 'next/headers';
import QRCode from 'qrcode';
import { QrCardView } from '@/components/booking/qr-card-view';
import { loadDemoPublicSiteData } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Digital QR Visiting Card (DEMO) — MyChamber',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CardPage() {
  const [siteData, headerStore] = await Promise.all([
    loadDemoPublicSiteData(),
    headers(),
  ]);

  const host = headerStore.get('host') ?? 'localhost:3000';
  const proto = headerStore.get('x-forwarded-proto') ?? 'http';
  const initialSiteUrl = `${proto}://${host}/`;

  const initialQrSvg = await QRCode.toString(initialSiteUrl, {
    type: 'svg',
    margin: 1,
    width: 200,
    color: {
      dark: '#0B3B40',
      light: '#FFFFFF',
    },
  });

  return (
    <QrCardView
      data={siteData}
      initialSiteUrl={initialSiteUrl}
      initialQrSvg={initialQrSvg}
    />
  );
}

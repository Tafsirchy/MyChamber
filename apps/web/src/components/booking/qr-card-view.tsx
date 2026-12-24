'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  CalendarPlus,
  Download,
  ExternalLink,
  MapPin,
  Phone,
  Printer,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';
import { formatRuleSchedule } from '@/components/site/formatters';
import type { PublicSiteData } from '@/components/site/types';

export interface QrCardViewProps {
  data: PublicSiteData;
  initialSiteUrl: string;
  initialQrSvg: string;
}

/**
 * Digital QR visiting card with scannable SVG QR code, printable layout, and .vcf download.
 */
export function QrCardView({
  data,
  initialSiteUrl,
  initialQrSvg,
}: QrCardViewProps) {
  const { locale } = useI18n();
  const [siteUrl, setSiteUrl] = useState(initialSiteUrl);
  const [qrSvg, setQrSvg] = useState(initialQrSvg);
  const [doorQrSvgs, setDoorQrSvgs] = useState<Record<string, string>>({});

  const fullChambers = data.chambers.filter((c) => c.bookingMode === 'full');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const liveUrl = `${window.location.origin}/`;
    setSiteUrl(liveUrl);

    let active = true;
    void QRCode.toString(liveUrl, {
      type: 'svg',
      margin: 1,
      width: 200,
      color: {
        dark: '#0B3B40',
        light: '#FFFFFF',
      },
    }).then((svg) => {
      if (active) {
        setQrSvg(svg);
      }
    });

    for (const chamber of data.chambers) {
      if (chamber.bookingMode !== 'full') continue;
      const doorUrl = `${window.location.origin}/door/${chamber.slug}`;
      void QRCode.toString(doorUrl, {
        type: 'svg',
        margin: 1,
        width: 160,
        color: {
          dark: '#0B3B40',
          light: '#FFFFFF',
        },
      }).then((svg) => {
        if (active) {
          setDoorQrSvgs((prev) => ({ ...prev, [chamber.id]: svg }));
        }
      });
    }

    return () => {
      active = false;
    };
  }, [data.chambers]);

  const { doctor, chambers, scheduleRules } = data;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {locale === 'bn'
              ? 'ডিজিটাল ভিজিটিং ও কিউআর কার্ড'
              : 'Digital Visiting & QR Card'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'কিউআর কোড স্ক্যান করে চেম্বারের সময়সূচি দেখুন অথবা ফোনে কন্টাক্ট সেভ করুন।'
              : 'Scan to open chamber schedule & serial booking, or save contact details directly.'}
          </p>
        </div>
      </div>

      {/* Printable Digital Visiting Card */}
      <article
        aria-labelledby="qr-card-doctor-name"
        className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs print:border-foreground/30 print:shadow-none"
      >
        <div className="border-b border-border bg-primary px-6 py-5 text-primary-foreground">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2
                id="qr-card-doctor-name"
                className="text-xl font-bold tracking-tight sm:text-2xl"
              >
                {doctor.name[locale]}
              </h2>
              <p className="text-sm font-medium text-white/90">
                {doctor.specialty[locale]}
              </p>
              <p className="text-xs text-white/80">{doctor.degrees[locale]}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {doctor.isDemo && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden={true} />
                  <span>{locale === 'bn' ? 'ডেমো' : 'DEMO'}</span>
                </span>
              )}
              <span className="rounded-full border border-white/30 bg-white/10 px-3 py-1 font-mono text-xs font-medium text-white">
                {locale === 'bn'
                  ? `বিএমডিসি: ${doctor.bmdcNo}`
                  : `BMDC: ${doctor.bmdcNo}`}
              </span>
            </div>
          </div>
        </div>

        <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="space-y-4">
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {locale === 'bn' ? 'চেম্বার ও সময়সূচি' : 'Chambers & Hours'}
              </h3>
              <ul className="space-y-3">
                {chambers.map((chamber) => {
                  const rules = scheduleRules.filter(
                    (r) => r.chamberId === chamber.id,
                  );
                  return (
                    <li
                      key={chamber.id}
                      className="space-y-1 rounded-xl border border-border bg-background p-3 text-xs"
                    >
                      <p className="font-bold text-foreground">
                        {chamber.name[locale]}
                      </p>
                      <p className="flex items-start gap-1.5 text-muted-foreground">
                        <MapPin
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                          aria-hidden={true}
                        />
                        <span>{chamber.address[locale]}</span>
                      </p>
                      <div className="space-y-0.5 pt-0.5 font-medium text-foreground">
                        {rules.map((rule) => (
                          <p key={rule.id}>{formatRuleSchedule(rule, locale)}</p>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm">
              <a
                href={`tel:${doctor.phone}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-muted px-3.5 py-2 font-mono text-xs font-semibold text-foreground hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Phone className="h-4 w-4 text-primary" aria-hidden={true} />
                <span>{doctor.phone}</span>
              </a>
              <span className="truncate font-mono text-xs text-muted-foreground">
                {siteUrl}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-muted p-4 text-center">
            <div
              role="img"
              aria-label={
                locale === 'bn'
                  ? 'ডাক্তারের ওয়েবসাইট কিউআর কোড'
                  : 'QR code linking to doctor chamber website'
              }
              className="h-44 w-44 overflow-hidden rounded-xl border border-border bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <p className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
              <QrCode className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'স্ক্যান করে সিরিয়াল নিন' : 'Scan for Schedule & Serial'}
              </span>
            </p>
          </div>
        </div>
      </article>

      {/* Card Actions */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <a
          href="/api/v1/public/card/vcf"
          download={`${doctor.slug}.vcf`}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>
            {locale === 'bn' ? 'কন্টাক্ট সেভ করুন (.vcf)' : 'Save Contact (.vcf)'}
          </span>
        </a>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Printer className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
          <span>{locale === 'bn' ? 'কার্ড প্রিন্ট করুন' : 'Print Visiting Card'}</span>
        </button>

        <Link
          href="/book"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>{locale === 'bn' ? 'অনলাইন সিরিয়াল নিন' : 'Book Serial Online'}</span>
        </Link>
      </div>

      {/* Printable Door QR Walk-In Poster Links for Full Chambers */}
      {fullChambers.length > 0 ? (
        <section
          aria-labelledby="door-qr-posters-heading"
          className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-xs print:break-inside-avoid print:shadow-none"
        >
          <div className="space-y-1">
            <h2
              id="door-qr-posters-heading"
              className="flex items-center gap-2 text-base font-bold text-foreground"
            >
              <QrCode className="h-4 w-4 text-primary" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'ডোর কিউআর ওয়াক-ইন পোস্টার'
                  : 'Door QR Walk-In Posters'}
              </span>
            </h2>
            <p className="text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'ব্যক্তিগত চেম্বারের দরজায় টাঙানোর জন্য — রোগীরা ওটিপি ছাড়াই ওয়াক-ইন অনুরোধ পাঠাতে পারবেন।'
                : 'Display at personal chamber entrances so walk-in patients can self-register without OTP.'}
            </p>
          </div>

          <ul className="space-y-3">
            {fullChambers.map((chamber) => (
              <li
                key={chamber.id}
                className="flex flex-col gap-4 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <p className="text-sm font-bold text-foreground">
                    {chamber.name[locale]}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {chamber.address[locale]}
                  </p>
                  <p className="font-mono text-xs text-primary">
                    /door/{chamber.slug}
                  </p>
                  <div className="pt-1 print:hidden">
                    <Link
                      href={`/door/${chamber.slug}`}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <ExternalLink
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden={true}
                      />
                      <span>
                        {locale === 'bn'
                          ? 'ডোর কিউআর পেজ দেখুন'
                          : 'Open Door QR Check-In'}
                      </span>
                    </Link>
                  </div>
                </div>

                {doorQrSvgs[chamber.id] ? (
                  <div
                    role="img"
                    aria-label={
                      locale === 'bn'
                        ? `${chamber.name.bn} ডোর কিউআর কোড`
                        : `${chamber.name.en} Door QR code`
                    }
                    className="h-32 w-32 shrink-0 overflow-hidden rounded-xl border border-border bg-white p-1.5 [&>svg]:h-full [&>svg]:w-full"
                    dangerouslySetInnerHTML={{
                      __html: doorQrSvgs[chamber.id]!,
                    }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  Printer,
  QrCode,
  Ticket,
} from 'lucide-react';
import type { BookingSource, VisitType } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { StatusBadge } from '@/components/shared/status-badge';
import { SessionStatusBadge } from '@/components/site/booking-mode-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  formatTime12h,
} from '@/components/site/formatters';
import type { Actor } from '@/server/adapters/types';
import type { TodayWorkspaceData } from './types';

type PrintLayoutMode = 'a4' | 'slips' | 'door_qr';

export interface PrintSheetViewProps {
  workspace: TodayWorkspaceData;
  actor: Actor;
  selectedChamberId?: string | null;
}

function getVisitTypeLabel(visitType: VisitType, locale: 'en' | 'bn'): string {
  const labels: Record<VisitType, { en: string; bn: string }> = {
    new: { en: 'New', bn: 'নতুন' },
    follow_up: { en: 'Follow-up', bn: 'ফলো-আপ' },
    report: { en: 'Report', bn: 'রিপোর্ট' },
  };
  return labels[visitType][locale];
}

function getSourceLabel(source: BookingSource, locale: 'en' | 'bn'): string {
  const labels: Record<BookingSource, { en: string; bn: string }> = {
    online: { en: 'Online', bn: 'অনলাইন' },
    walk_in: { en: 'Walk-in', bn: 'ওয়াক-ইন' },
    phone: { en: 'Phone', bn: 'ফোন' },
    door_qr: { en: 'Door QR', bn: 'ডোর কিউআর' },
  };
  return labels[source][locale];
}

/**
 * Printable A4 full-day patient roster and cuttable small serial slip grid
 * scoped to the actor's allowed chambers.
 */
export function PrintSheetView({
  workspace,
  actor: _actor,
  selectedChamberId,
}: PrintSheetViewProps) {
  const { locale } = useI18n();
  const [layoutMode, setLayoutMode] = useState<PrintLayoutMode>('a4');
  const [doorUrl, setDoorUrl] = useState('');
  const [doorQrSvg, setDoorQrSvg] = useState('');

  const activeSession = workspace.activeSession;
  const activeChamber =
    workspace.activeChamber ??
    (selectedChamberId
      ? workspace.chambers.find((c) => c.id === selectedChamberId)
      : undefined) ??
    workspace.chambers[0] ??
    null;

  const sessionChamber = activeSession
    ? (workspace.chambers.find((c) => c.id === activeSession.chamberId) ??
      activeChamber)
    : activeChamber;

  const activeAppointments = workspace.appointments;
  const supportsDoorQr = sessionChamber?.bookingMode === 'full';

  useEffect(() => {
    if (!sessionChamber || sessionChamber.bookingMode !== 'full') {
      setDoorUrl('');
      setDoorQrSvg('');
      return;
    }

    const pathUrl = `/door/${sessionChamber.slug}`;
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${pathUrl}`
        : pathUrl;
    setDoorUrl(fullUrl);

    let active = true;
    void QRCode.toString(fullUrl, {
      type: 'svg',
      margin: 1,
      width: 240,
      color: {
        dark: '#0B3B40',
        light: '#FFFFFF',
      },
    }).then((svg) => {
      if (active) {
        setDoorQrSvg(svg);
      }
    });

    return () => {
      active = false;
    };
  }, [sessionChamber]);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5 print:hidden">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">
              {locale === 'bn'
                ? 'প্রিন্ট তালিকা ও সিরিয়াল স্লিপ'
                : 'Print Queue List & Serial Slips'}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'চেম্বার ডেস্কের জন্য এ৪ পূর্ণাঙ্গ তালিকা অথবা রোগীর হাতে দেওয়ার ছোট সিরিয়াল স্লিপ প্রিন্ট করুন।'
                : 'Print an A4 full-day desk roster or cuttable small serial slips for your assigned chamber.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={
                sessionChamber
                  ? `/panel/today?chamberId=${encodeURIComponent(sessionChamber.id)}`
                  : '/panel/today'
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'কিউ বোর্ডে ফিরুন' : 'Back to Queue'}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={
                layoutMode === 'door_qr'
                  ? !supportsDoorQr
                  : !activeSession || activeAppointments.length === 0
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Printer className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'এখনই প্রিন্ট করুন' : 'Print Sheet'}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div
            role="group"
            aria-label={
              locale === 'bn' ? 'প্রিন্ট লেআউট নির্বাচন' : 'Print layout mode'
            }
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              onClick={() => setLayoutMode('a4')}
              aria-pressed={layoutMode === 'a4'}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                layoutMode === 'a4'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-foreground hover:bg-muted'
              }`}
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'এ৪ পূর্ণাঙ্গ তালিকা' : 'A4 Full Day List'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLayoutMode('slips')}
              aria-pressed={layoutMode === 'slips'}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                layoutMode === 'slips'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-foreground hover:bg-muted'
              }`}
            >
              <Ticket className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'ছোট সিরিয়াল স্লিপ' : 'Small Serial Slips'}
              </span>
            </button>

            {supportsDoorQr ? (
              <button
                type="button"
                onClick={() => setLayoutMode('door_qr')}
                aria-pressed={layoutMode === 'door_qr'}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  layoutMode === 'door_qr'
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface text-foreground hover:bg-muted'
                }`}
              >
                <QrCode className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>
                  {locale === 'bn' ? 'ডোর কিউআর পোস্টার' : 'Door QR Poster'}
                </span>
              </button>
            ) : null}
          </div>

          {sessionChamber ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Building2 className="h-4 w-4 text-primary" aria-hidden={true} />
              <span className="font-semibold text-foreground">
                {sessionChamber.name[locale]}
              </span>
              <span>·</span>
              <span>{sessionChamber.area[locale]}</span>
            </div>
          ) : null}
        </div>
      </section>

      {layoutMode === 'door_qr' && supportsDoorQr && sessionChamber ? (
        <section
          data-testid="print-door-qr-poster"
          className="mx-auto max-w-2xl rounded-2xl border border-border bg-surface p-6 text-center shadow-xs sm:p-8 print:rounded-none print:border-foreground/30 print:shadow-none"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3.5 py-1 text-xs font-semibold text-primary">
            <QrCode className="h-4 w-4" aria-hidden={true} />
            <span>
              {locale === 'bn'
                ? 'ডোর কিউআর ওয়াক-ইন চেক-ইন পোস্টার'
                : 'Chamber Door Walk-In QR Poster'}
            </span>
          </div>

          <h2 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {sessionChamber.name[locale]}
          </h2>
          <p className="mt-1 text-base font-medium text-primary">
            {workspace.doctor.name[locale]}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {sessionChamber.address[locale]}
          </p>

          <div className="mx-auto mt-6 flex max-w-xs flex-col items-center gap-3 rounded-2xl border-2 border-primary/25 bg-muted/60 p-5">
            {doorQrSvg ? (
              <div
                role="img"
                aria-label={
                  locale === 'bn'
                    ? 'ডোর কিউআর ওয়াক-ইন নিবন্ধন কোড'
                    : 'Door QR code for walk-in check-in'
                }
                className="h-56 w-56 overflow-hidden rounded-xl border border-border bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: doorQrSvg }}
              />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center rounded-xl border border-border bg-white text-xs text-muted-foreground">
                {locale === 'bn' ? 'কিউআর তৈরি হচ্ছে...' : 'Generating QR...'}
              </div>
            )}
            <p className="text-sm font-bold text-foreground">
              {locale === 'bn'
                ? 'ওয়াক-ইন সিরিয়ালের জন্য স্ক্যান করুন'
                : 'Scan for Walk-In Serial'}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {locale === 'bn'
                ? 'কোনো ওটিপি প্রয়োজন নেই। ফর্ম পূরণ করুন — চেম্বার ডেস্ক অনুমোদন করলে আপনার সিরিয়াল নির্ধারিত হবে।'
                : 'No OTP required. Submit your details and wait for the desk assistant to confirm your serial number.'}
            </p>
            <p className="break-all font-mono text-xs font-semibold text-primary">
              {doorUrl || `/door/${sessionChamber.slug}`}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 print:hidden">
            <Link
              href={`/door/${sessionChamber.slug}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'ডোর কিউআর পেজ খুলুন'
                  : 'Open Door QR Check-In Page'}
              </span>
            </Link>
          </div>
        </section>
      ) : !activeSession || !sessionChamber ? (
        <section className="rounded-2xl border border-border bg-surface p-6 text-center shadow-xs">
          <Calendar
            className="mx-auto h-8 w-8 text-primary"
            aria-hidden={true}
          />
          <h2 className="mt-3 text-lg font-bold text-foreground">
            {locale === 'bn'
              ? 'আজকের জন্য কোনো সক্রিয় সেশন নেই'
              : 'No Active Session Scheduled Today'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {sessionChamber
              ? locale === 'bn'
                ? `${sessionChamber.name.bn}-এ আজ (${formatDateLabel(workspace.date, 'bn')}) কোনো সেশন খোলা নেই।`
                : `${sessionChamber.name.en} has no scheduled session for today (${formatDateLabel(workspace.date, 'en')}).`
              : locale === 'bn'
                ? 'আপনার নির্ধারিত চেম্বারে আজ কোনো সেশন নেই।'
                : 'No assigned chamber has an active session today.'}
          </p>
        </section>
      ) : layoutMode === 'a4' ? (
        <section
          data-testid="print-a4-list"
          className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        >
          <div className="border-b border-border pb-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-foreground sm:text-xl">
                  {sessionChamber.name[locale]}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {workspace.doctor.name[locale]} · {sessionChamber.address[locale]}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <SessionStatusBadge
                  status={activeSession.status}
                  locale={locale}
                />
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 font-semibold text-foreground tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                  {formatDateLabel(activeSession.date, locale)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 font-semibold text-foreground tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                  {formatTime12h(activeSession.startTime, locale)} –{' '}
                  {formatTime12h(activeSession.endTime, locale)}
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground tabular-nums">
              <span>
                {locale === 'bn' ? 'মোট সিরিয়াল:' : 'Total Serials:'}{' '}
                <strong className="text-foreground">
                  {formatDigits(activeAppointments.length, locale)}
                </strong>
              </span>
              <span>
                {locale === 'bn' ? 'অনলাইন / ওয়াক-ইন:' : 'Online / Walk-in:'}{' '}
                <strong className="text-foreground">
                  {formatDigits(activeSession.onlineBooked, locale)} /{' '}
                  {formatDigits(activeSession.walkInBooked, locale)}
                </strong>
              </span>
              {activeSession.delayMinutes > 0 ? (
                <span>
                  {locale === 'bn' ? 'বিলম্ব:' : 'Delay:'}{' '}
                  <strong className="text-foreground">
                    +{formatDigits(activeSession.delayMinutes, locale)}{' '}
                    {locale === 'bn' ? 'মিনিট' : 'min'}
                  </strong>
                </span>
              ) : null}
            </div>
          </div>

          {activeAppointments.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'এই সেশনে এখনো কোনো রোগী নিবন্ধিত হয়নি।'
                : 'No patients are booked in this session yet.'}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/60 text-xs font-semibold text-foreground">
                    <th className="px-3 py-2.5">
                      {locale === 'bn' ? 'সিরিয়াল' : 'Serial'}
                    </th>
                    <th className="px-3 py-2.5">
                      {locale === 'bn' ? 'রোগীর নাম ও মোবাইল' : 'Patient & Phone'}
                    </th>
                    <th className="px-3 py-2.5">
                      {locale === 'bn' ? 'ভিজিটের ধরন' : 'Visit & Source'}
                    </th>
                    <th className="px-3 py-2.5">
                      {locale === 'bn' ? 'অবস্থা' : 'Status'}
                    </th>
                    <th className="px-3 py-2.5">
                      {locale === 'bn' ? 'ফি' : 'Fee'}
                    </th>
                    <th className="px-3 py-2.5">
                      {locale === 'bn' ? 'মন্তব্য' : 'Desk Note'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {activeAppointments.map((apt) => (
                    <tr key={apt.id} className="align-top">
                      <td className="px-3 py-2.5 font-bold text-primary tabular-nums whitespace-nowrap">
                        #{formatDigits(apt.serial, locale)}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-foreground">
                          {apt.patientSnapshot.name}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatDigits(apt.patientSnapshot.age, locale)}{' '}
                          {locale === 'bn' ? 'ব.' : 'yrs'} ·{' '}
                          {formatDigits(apt.patientSnapshot.phone, locale)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <p className="font-medium text-foreground">
                          {getVisitTypeLabel(apt.visitType, locale)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {getSourceLabel(apt.source, locale)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusBadge status={apt.status} locale={locale} />
                      </td>
                      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-foreground">
                          {formatBdt(apt.feeExpected, locale)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {apt.feePaid > 0
                            ? `${locale === 'bn' ? 'পরিশোধিত' : 'Paid'} ${formatBdt(apt.feePaid, locale)}`
                            : apt.feeExpected === 0
                              ? locale === 'bn'
                                ? 'ফ্রি'
                                : 'Free'
                              : locale === 'bn'
                                ? 'বকেয়া'
                                : 'Due'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">
                        {apt.priorityReason
                          ? `${locale === 'bn' ? 'জরুরি:' : 'Urgent:'} ${apt.priorityReason}`
                          : (apt.chiefComplaint ?? '—')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section
          data-testid="print-serial-slips"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2"
        >
          {activeAppointments.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-border bg-surface p-6 text-center text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'স্লিপ প্রিন্ট করার মতো কোনো রোগী নেই।'
                : 'No appointments available for serial slips.'}
            </div>
          ) : (
            activeAppointments.map((apt) => (
              <article
                key={apt.id}
                data-testid="serial-slip-card"
                className="break-inside-avoid rounded-2xl border border-dashed border-border bg-surface p-4 shadow-xs print:rounded-lg print:border-foreground/40 print:shadow-none"
              >
                <div className="flex items-start justify-between gap-2 border-b border-border pb-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {sessionChamber.name[locale]}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {workspace.doctor.name[locale]}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-xl bg-muted px-3 py-1 text-lg font-extrabold text-primary tabular-nums">
                    #{formatDigits(apt.serial, locale)}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-foreground">
                      {apt.patientSnapshot.name}
                    </span>
                    <StatusBadge status={apt.status} locale={locale} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                    <span>
                      {formatDateLabel(activeSession.date, locale)} ·{' '}
                      {formatTime12h(activeSession.startTime, locale)} –{' '}
                      {formatTime12h(activeSession.endTime, locale)}
                    </span>
                    <span>
                      {formatDigits(apt.patientSnapshot.phone, locale)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs">
                    <span className="font-semibold text-foreground">
                      {getVisitTypeLabel(apt.visitType, locale)} ·{' '}
                      {getSourceLabel(apt.source, locale)}
                    </span>
                    <span className="font-semibold text-primary tabular-nums">
                      {formatBdt(apt.feeExpected, locale)}
                    </span>
                  </div>

                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {locale === 'bn' ? 'ট্র্যাকিং:' : 'Tracking:'}{' '}
                    <span className="font-mono font-semibold text-foreground">
                      {apt.trackingToken}
                    </span>
                  </p>
                </div>
              </article>
            ))
          )}
        </section>
      )}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  ClockAlert,
  FileText,
  Loader2,
  Lock,
  MapPin,
  Phone,
  Radio,
  RefreshCw,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  AppointmentStatus,
  LocalizedText,
  SessionStatus,
  VisitType,
} from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { StatusBadge } from '@/components/shared/status-badge';
import { SessionStatusBadge } from '@/components/site/booking-mode-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  formatTime12h,
} from '@/components/site/formatters';

export interface UploadedReportSummary {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  deleteAfter: string;
}

export interface PublicQueueStatus {
  trackingToken: string;
  serial: number;
  status: AppointmentStatus;
  visitType: VisitType;
  patientName: string;
  feeExpected: number;
  feePaid: number;
  doctorName: LocalizedText;
  chamberName: LocalizedText;
  chamberArea: LocalizedText;
  chamberAddress: LocalizedText;
  chamberPhone: string;
  sessionId: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  sessionStatus: SessionStatus;
  delayMinutes: number;
  currentSerial: number;
  patientsAhead: number;
  estimatedWaitMinutes: number;
  isEstimate: true;
  estimateDisclaimer: LocalizedText;
  canCancel: boolean;
  uploadedReports?: UploadedReportSummary[];
}

const ALLOWED_REPORT_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function formatFileSize(bytes: number, locale: 'en' | 'bn'): string {
  if (bytes >= 1024 * 1024) {
    const mb = (bytes / (1024 * 1024)).toFixed(1);
    return locale === 'bn' ? `${formatDigits(mb, 'bn')} এমবি` : `${mb} MB`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return locale === 'bn' ? `${formatDigits(kb, 'bn')} কেবি` : `${kb} KB`;
}

/**
 * Live SSE-powered serial queue tracker with delay banner, explicit wait-time estimate
 * disclaimer, and 1-tap self-cancellation confirmation.
 */
export function LiveQueueTracker({
  initialData,
}: {
  initialData: PublicQueueStatus;
}) {
  const { locale } = useI18n();
  const [queue, setQueue] = useState<PublicQueueStatus>(initialData);
  const [sseConnected, setSseConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Private lab report upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploadingReport, setIsUploadingReport] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadedReports, setUploadedReports] = useState<
    UploadedReportSummary[]
  >(initialData.uploadedReports ?? []);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (queue.uploadedReports) {
      setUploadedReports(queue.uploadedReports);
    }
  }, [queue.uploadedReports]);

  const refreshQueue = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const response = await fetch(
        `/api/v1/public/queue/${encodeURIComponent(queue.trackingToken)}`,
        { cache: 'no-store' },
      );
      if (response.ok) {
        const next = (await response.json()) as PublicQueueStatus;
        setQueue(next);
        setActionError(null);
      }
    } catch {
      // Keep current state cleanly if a transient poll fails
    } finally {
      setIsRefreshing(false);
    }
  }, [queue.trackingToken]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      return;
    }

    const url = `/api/v1/events/stream?sessionId=${encodeURIComponent(queue.sessionId)}`;
    const source = new EventSource(url);

    const handleLiveUpdate = () => {
      void refreshQueue();
    };

    source.addEventListener('connected', () => {
      setSseConnected(true);
    });
    source.addEventListener('queue.updated', handleLiveUpdate);
    source.addEventListener('session.updated', handleLiveUpdate);
    source.addEventListener('booking.created', handleLiveUpdate);
    source.addEventListener('booking.cancelled', handleLiveUpdate);

    source.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      source.close();
      setSseConnected(false);
    };
  }, [queue.sessionId, refreshQueue]);

  async function handleConfirmCancel() {
    setIsCancelling(true);
    setActionError(null);
    try {
      const response = await fetch(
        `/api/v1/public/appointments/${encodeURIComponent(queue.trackingToken)}/cancel`,
        { method: 'POST' },
      );
      const payload = (await response.json()) as {
        error?: { message?: string };
      };
      if (!response.ok) {
        setActionError(
          payload.error?.message ??
            (locale === 'bn'
              ? 'সিরিয়াল বাতিল করা যায়নি।'
              : 'Could not cancel this serial.'),
        );
        return;
      }
      setConfirmCancelOpen(false);
      await refreshQueue();
    } catch {
      setActionError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে বাতিল করা যায়নি।'
          : 'Network error while cancelling. Please try again.',
      );
    } finally {
      setIsCancelling(false);
    }
  }

  async function handleReportUpload(e: FormEvent) {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    if (!selectedFile) {
      setUploadError(
        locale === 'bn'
          ? 'অনুগ্রহ করে প্রথমে একটি পিডিএফ বা ছবি নির্বাচন করুন।'
          : 'Please select a PDF or image report file first.',
      );
      return;
    }

    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      setUploadError(
        locale === 'bn'
          ? 'ফাইলের আকার সর্বোচ্চ ৫ এমবি হতে পারবে।'
          : 'File size must not exceed 5 MB.',
      );
      return;
    }

    if (!ALLOWED_REPORT_MIMES.has(selectedFile.type)) {
      setUploadError(
        locale === 'bn'
          ? 'শুধুমাত্র PDF, JPG, PNG বা WebP ফাইল আপলোড করা যাবে।'
          : 'Only PDF, JPEG, PNG, and WebP files are accepted.',
      );
      return;
    }

    setIsUploadingReport(true);
    try {
      const signRes = await fetch('/api/v1/public/uploads/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingToken: queue.trackingToken,
          fileName: selectedFile.name,
          mimeType: selectedFile.type,
          size: selectedFile.size,
        }),
      });
      const signPayload = (await signRes.json()) as {
        uploadUrl?: string;
        error?: { message?: string };
      };
      if (!signRes.ok || !signPayload.uploadUrl) {
        setUploadError(
          signPayload.error?.message ??
            (locale === 'bn'
              ? 'রিপোর্ট আপলোড লিংক তৈরি করা যায়নি।'
              : 'Could not initialize secure upload.'),
        );
        return;
      }

      const uploadRes = await fetch(signPayload.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': selectedFile.type },
        body: selectedFile,
      });
      const uploadPayload = (await uploadRes.json()) as {
        report?: UploadedReportSummary;
        error?: { message?: string };
      };
      if (!uploadRes.ok || !uploadPayload.report) {
        setUploadError(
          uploadPayload.error?.message ??
            (locale === 'bn'
              ? 'রিপোর্ট আপলোড করা যায়নি। অনুগ্রহ করে ফাইলটি যাচাই করুন।'
              : 'Upload failed. Please verify the file format and try again.'),
        );
        return;
      }

      const createdReport = uploadPayload.report;
      setUploadedReports((prev) => [
        createdReport,
        ...prev.filter((item) => item.id !== createdReport.id),
      ]);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setUploadSuccess(
        locale === 'bn'
          ? `“${createdReport.fileName}” নিরাপদে আপলোড হয়েছে।`
          : `“${createdReport.fileName}” uploaded privately for your doctor.`,
      );
      await refreshQueue();
    } catch {
      setUploadError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটির কারণে রিপোর্ট আপলোড হয়নি। আপনার নির্বাচিত ফাইল সংরক্ষিত আছে।'
          : 'Network error while uploading report. Your selected file is preserved.',
      );
    } finally {
      setIsUploadingReport(false);
    }
  }

  const canUploadReport =
    queue.status !== 'cancelled' && queue.status !== 'no_show';

  const disclaimerText =
    locale === 'bn'
      ? 'এটি আনুমানিক সময় — প্রকৃত সময় রোগী ভেদে পরিবর্তিত হতে পারে'
      : 'Estimated time only — actual consultation time varies by patient';

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Header Summary */}
      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {locale === 'bn'
                ? 'লাইভ সিরিয়াল ট্র্যাকার'
                : 'Live Serial Tracker'}
            </h1>
            <p className="text-sm font-semibold text-primary">
              {queue.doctorName[locale]}
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              {queue.trackingToken} · {queue.patientName}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={queue.status} />
            <SessionStatusBadge status={queue.sessionStatus} />
          </div>
        </div>

        {/* Delay / Status Banners */}
        {queue.delayMinutes > 0 && queue.sessionStatus !== 'cancelled' && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-[#D99B26] bg-[var(--warning)] px-4 py-3 text-sm font-semibold text-[var(--foreground)]"
          >
            <ClockAlert className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>
              {locale === 'bn'
                ? `ডাক্তার আনুমানিক ${formatDigits(queue.delayMinutes, 'bn')} মিনিট বিলম্বে আছেন`
                : `Doctor is running approx. ${queue.delayMinutes} min behind schedule`}
            </span>
          </div>
        )}

        {queue.sessionStatus === 'cancelled' && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-[#B3261E]/35 bg-[#FDECEC] px-4 py-3 text-sm font-semibold text-[var(--danger)]"
          >
            <XCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>
              {locale === 'bn'
                ? 'আজকের এই সেশনটি বাতিল করা হয়েছে। অনুগ্রহ করে চেম্বারে যোগাযোগ করুন।'
                : 'This chamber session has been cancelled. Please contact the chamber desk.'}
            </span>
          </div>
        )}

        {/* Live Soft Mint Metrics */}
        <div className="space-y-3 rounded-2xl border border-border bg-muted p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                {locale === 'bn' ? 'আপনার সিরিয়াল' : 'Your Serial'}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-primary">
                #{formatDigits(queue.serial, locale)}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                {locale === 'bn' ? 'চলমান সিরিয়াল' : 'Current Serial'}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-foreground">
                #{formatDigits(queue.currentSerial, locale)}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                {locale === 'bn' ? 'আপনার আগে আছেন' : 'Patients Ahead'}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-foreground">
                {formatDigits(queue.patientsAhead, locale)}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                {locale === 'bn' ? 'আনুমানিক অপেক্ষা' : 'Est. Wait'}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-foreground">
                ~{formatDigits(queue.estimatedWaitMinutes, locale)}{' '}
                <span className="text-sm font-semibold">
                  {locale === 'bn' ? 'মি.' : 'min'}
                </span>
              </p>
            </div>
          </div>

          <p className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs font-medium text-muted-foreground">
            {disclaimerText}
          </p>
        </div>

        {/* Chamber & Session Info */}
        <div className="grid gap-3 rounded-2xl border border-border bg-background p-4 text-sm sm:grid-cols-2">
          <div className="space-y-1">
            <p className="font-bold text-foreground">
              {queue.chamberName[locale]}
            </p>
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden={true} />
              <span>{queue.chamberAddress[locale]}</span>
            </p>
          </div>

          <div className="space-y-1 text-xs">
            <p className="flex items-center gap-1.5 font-medium text-foreground">
              <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
              <span>{formatDateLabel(queue.sessionDate, locale)}</span>
            </p>
            <p className="flex items-center gap-1.5 font-medium text-foreground">
              <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
              <span>
                {formatTime12h(queue.startTime, locale)} –{' '}
                {formatTime12h(queue.endTime, locale)}
              </span>
            </p>
            <p className="text-muted-foreground">
              {locale === 'bn' ? 'নির্ধারিত ফি: ' : 'Expected Fee: '}
              <strong className="text-foreground">
                {formatBdt(queue.feeExpected, locale)}
              </strong>
            </p>
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#B3261E]/35 bg-[#FDECEC] px-4 py-3 text-sm text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{actionError}</span>
          </div>
        )}

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground">
              <Radio
                className={`h-3.5 w-3.5 ${
                  sseConnected ? 'text-[var(--success)]' : 'text-muted-foreground'
                }`}
                aria-hidden={true}
              />
              <span>
                {sseConnected
                  ? locale === 'bn'
                    ? 'লাইভ আপডেট চালু'
                    : 'Live updates active'
                  : locale === 'bn'
                    ? 'ম্যানুয়াল রিফ্রেশ প্রস্তুত'
                    : 'Ready to refresh'}
              </span>
            </span>

            <button
              type="button"
              onClick={() => void refreshQueue()}
              disabled={isRefreshing}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-primary ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden={true}
              />
              <span>{locale === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>

            <a
              href={`tel:${queue.chamberPhone}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Phone className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
              <span>{queue.chamberPhone}</span>
            </a>
          </div>

          {queue.canCancel && !confirmCancelOpen && (
            <button
              type="button"
              onClick={() => setConfirmCancelOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#B3261E]/35 bg-surface px-4 py-2 text-xs font-semibold text-[var(--danger)] transition-colors hover:bg-[#FDECEC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <XCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'সিরিয়াল বাতিল করুন' : 'Cancel My Serial'}
              </span>
            </button>
          )}
        </div>

        {/* 1-tap Self-Cancel Confirmation */}
        {confirmCancelOpen && queue.canCancel && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B3261E]/35 bg-[#FDECEC] p-4">
            <p className="text-sm font-semibold text-[var(--danger)]">
              {locale === 'bn'
                ? 'আপনি কি নিশ্চিতভাবে আপনার এই সিরিয়ালটি বাতিল করতে চান?'
                : 'Confirm cancelling your chamber serial?'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(false)}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {locale === 'bn' ? 'সিরিয়াল রাখুন' : 'Keep Serial'}
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => void handleConfirmCancel()}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              >
                {isCancelling
                  ? locale === 'bn'
                    ? 'বাতিল হচ্ছে...'
                    : 'Cancelling...'
                  : locale === 'bn'
                    ? 'হ্যাঁ, বাতিল করুন'
                    : 'Yes, Cancel Serial'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Private Lab Report Upload Card */}
      <section
        data-testid="patient-report-upload-card"
        className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
              <FileText className="h-5 w-5 shrink-0 text-primary" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'ল্যাব রিপোর্ট আপলোড করুন (ঐচ্ছিক)'
                  : 'Upload Lab Reports (Optional)'}
              </span>
            </h2>
            <p className="text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'পরামর্শের আগে আপনার পরীক্ষার রিপোর্ট (PDF, JPG, PNG বা WebP — সর্বোচ্চ ৫ এমবি) নিরাপদে চিকিৎসকের কাছে পাঠান।'
                : 'Share recent test reports (PDF, JPG, PNG, or WebP — max 5 MB) privately with your doctor ahead of consultation.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-[11px] font-semibold text-foreground">
            <Lock className="h-3 w-3 shrink-0 text-primary" aria-hidden={true} />
            <span>
              {locale === 'bn'
                ? 'ব্যক্তিগত · ৯০ দিন সংরক্ষিত'
                : 'Private · 90-day retention'}
            </span>
          </span>
        </div>

        {canUploadReport ? (
          <form onSubmit={(e) => void handleReportUpload(e)} className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="sr-only" htmlFor="lab-report-file-input">
                {locale === 'bn'
                  ? 'ল্যাব রিপোর্ট ফাইল নির্বাচন করুন'
                  : 'Select lab report file'}
              </label>
              <input
                ref={fileInputRef}
                id="lab-report-file-input"
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setSelectedFile(file);
                  setUploadError(null);
                  setUploadSuccess(null);
                }}
                className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-foreground hover:file:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
              <button
                type="submit"
                disabled={isUploadingReport || !selectedFile}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              >
                {isUploadingReport ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
                ) : (
                  <Upload className="h-4 w-4 shrink-0" aria-hidden={true} />
                )}
                <span>
                  {isUploadingReport
                    ? locale === 'bn'
                      ? 'আপলোড হচ্ছে...'
                      : 'Uploading...'
                    : locale === 'bn'
                      ? 'রিপোর্ট আপলোড করুন'
                      : 'Upload Report'}
                </span>
              </button>
            </div>

            {selectedFile ? (
              <p className="text-xs text-muted-foreground tabular-nums">
                {locale === 'bn' ? 'নির্বাচিত ফাইল: ' : 'Selected: '}
                <strong className="text-foreground">{selectedFile.name}</strong>{' '}
                ({formatFileSize(selectedFile.size, locale)})
              </p>
            ) : null}

            {uploadError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#B3261E]/35 bg-[#FDECEC] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{uploadError}</span>
              </div>
            ) : null}

            {uploadSuccess ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-[#2E7D4F]/30 bg-[#E8F5EE] px-3.5 py-2.5 text-xs font-medium text-[var(--success)]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{uploadSuccess}</span>
              </div>
            ) : null}
          </form>
        ) : (
          <p className="rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-muted-foreground">
            {locale === 'bn'
              ? 'বাতিল বা অনুপস্থিত সিরিয়ালে নতুন রিপোর্ট আপলোড করা যাবে না।'
              : 'Report uploads are closed for cancelled or no-show serials.'}
          </p>
        )}

        {uploadedReports.length > 0 ? (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-semibold text-foreground">
              {locale === 'bn'
                ? 'এই সিরিয়ালের আপলোডকৃত রিপোর্ট'
                : 'Uploaded Reports for This Serial'}
            </p>
            <ul className="space-y-2">
              {uploadedReports.map((rep) => (
                <li
                  key={rep.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden={true} />
                    <span className="truncate">{rep.fileName}</span>
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatFileSize(rep.size, locale)} ·{' '}
                    {formatDateLabel(rep.createdAt.slice(0, 10), locale)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link
          href="/queue"
          className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface px-4 py-2 font-semibold text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {locale === 'bn' ? 'টিভি লাইভ কিউ দেখুন' : 'View Waiting Room Board'}
        </Link>
        <Link
          href="/book"
          className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface px-4 py-2 font-semibold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {locale === 'bn' ? 'নতুন সিরিয়াল বুক করুন' : 'Book Another Serial'}
        </Link>
      </div>
    </div>
  );
}

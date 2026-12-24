'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CalendarClock,
  CalendarOff,
  CheckCircle2,
  Eye,
  Loader2,
  MessageSquare,
  XCircle,
} from 'lucide-react';
import type { Chamber, Holiday, Notification } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import {
  formatDateLabel,
  formatDigits,
  formatTime12h,
  getDhakaTodayDate,
} from '@/components/site/formatters';
import type { Actor } from '@/server/adapters/types';
import { DoctorAccessNotice } from './doctor-access-notice';

export interface LeaveCalendarData {
  holidays: Holiday[];
  chambers: Chamber[];
}

export interface LeaveCalendarViewProps {
  actor: Actor;
  initialData: LeaveCalendarData;
}

interface PreviewAffectedSession {
  id: string;
  chamberId: string;
  date: string;
  startTime: string;
  endTime: string;
  bookedCount?: number;
}

interface LeavePreviewResult {
  action: 'preview';
  affectedCount: number;
  affectedBookings: number;
  affectedSessionCount: number;
  affectedSessions: PreviewAffectedSession[];
}

interface LeaveConfirmationResult {
  action: 'migrate_and_notify' | 'cancel_and_notify';
  holiday: Holiday;
  affectedCount: number;
  affectedBookings: number;
  migratedCount?: number;
  cancelledFallbackCount?: number;
  migratedBookings?: Array<{
    appointmentId: string;
    previousSessionId: string;
    targetSessionId: string;
    targetDate: string;
    targetStartTime: string;
    newSerial: number;
    patientName: string;
  }>;
  notifications: Notification[];
}

/**
 * Calm Ink Teal & White Leave & Holiday Calendar with 2-step impact preview
 * (Migrate Bookings & Notify vs Cancel Bookings & Notify), simulated SMS summary,
 * bilingual EN/বাংলা support, and ZERO Coral buttons.
 */
export function LeaveCalendarView({
  actor,
  initialData,
}: LeaveCalendarViewProps) {
  const { locale } = useI18n();
  const isDoctor = actor.role === 'doctor' || actor.role === 'super_admin';

  const defaultToday = useMemo(() => getDhakaTodayDate(), []);

  const [holidays, setHolidays] = useState<Holiday[]>(initialData.holidays);
  const [chambers, setChambers] = useState<Chamber[]>(initialData.chambers);

  useEffect(() => {
    setHolidays(initialData.holidays);
    setChambers(initialData.chambers);
  }, [initialData]);

  // Leave form state — preserved on validation or server errors
  const [chamberScope, setChamberScope] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>(defaultToday);
  const [toDate, setToDate] = useState<string>(defaultToday);
  const [messageEn, setMessageEn] = useState<string>(
    'Chamber closed due to medical conference.',
  );
  const [messageBn, setMessageBn] = useState<string>(
    'চিকিৎসক সম্মেলনের কারণে চেম্বার বন্ধ থাকবে।',
  );

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<
    'migrate_and_notify' | 'cancel_and_notify' | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<LeavePreviewResult | null>(null);
  const [confirmation, setConfirmation] =
    useState<LeaveConfirmationResult | null>(null);

  const chamberMap = useMemo(
    () => new Map(chambers.map((c) => [c.id, c])),
    [chambers],
  );

  if (!isDoctor) {
    return <DoctorAccessNotice />;
  }

  function buildRequestPayload(
    action: 'preview' | 'migrate_and_notify' | 'cancel_and_notify',
  ) {
    return {
      chamberId: chamberScope === 'all' ? null : chamberScope,
      from: fromDate,
      to: toDate,
      message: {
        en: messageEn.trim() || 'Chamber closed on scheduled leave.',
        bn: messageBn.trim() || 'নির্ধারিত ছুটির কারণে চেম্বার বন্ধ থাকবে।',
      },
      action,
    };
  }

  async function handlePreview(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setConfirmation(null);

    if (!fromDate || !toDate) {
      setError(
        locale === 'bn'
          ? 'অনুগ্রহ করে শুরু এবং শেষের তারিখ নির্বাচন করুন।'
          : 'Please select both start and end dates.',
      );
      return;
    }

    if (fromDate > toDate) {
      setError(
        locale === 'bn'
          ? 'শেষের তারিখ অবশ্যই শুরুর তারিখের সমান বা পরে হতে হবে।'
          : 'End date must be on or after start date.',
      );
      return;
    }

    setIsPreviewing(true);
    try {
      const res = await fetch('/api/v1/panel/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildRequestPayload('preview')),
      });

      const body = (await res.json()) as Partial<LeavePreviewResult> & {
        error?: { message?: string };
      };

      if (!res.ok) {
        setError(
          body.error?.message ??
            (locale === 'bn'
              ? 'প্রভাবিত বুকিং যাচাই করা যায়নি।'
              : 'Could not preview affected bookings.'),
        );
        return;
      }

      setPreview({
        action: 'preview',
        affectedCount: body.affectedCount ?? 0,
        affectedBookings: body.affectedBookings ?? body.affectedCount ?? 0,
        affectedSessionCount:
          body.affectedSessionCount ?? body.affectedSessions?.length ?? 0,
        affectedSessions: Array.isArray(body.affectedSessions)
          ? body.affectedSessions
          : [],
      });
    } catch {
      setError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটি। আপনার পূরণকৃত তথ্য সংরক্ষিত আছে।'
          : 'Network error while previewing leave impact. Your inputs are preserved.',
      );
    } finally {
      setIsPreviewing(false);
    }
  }

  async function handleConfirmLeave(
    action: 'migrate_and_notify' | 'cancel_and_notify',
  ) {
    setError(null);
    setSubmittingAction(action);

    try {
      const res = await fetch('/api/v1/panel/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildRequestPayload(action)),
      });

      const body = (await res.json()) as Partial<LeaveConfirmationResult> & {
        error?: { message?: string };
      };

      if (!res.ok) {
        setError(
          body.error?.message ??
            (locale === 'bn'
              ? 'ছুটি সংরক্ষণ ও নোটিশ পাঠানো যায়নি।'
              : 'Could not confirm leave and send patient notices.'),
        );
        return;
      }

      const confirmed: LeaveConfirmationResult = {
        action,
        holiday: body.holiday!,
        affectedCount: body.affectedCount ?? 0,
        affectedBookings: body.affectedBookings ?? body.affectedCount ?? 0,
        migratedCount: body.migratedCount,
        cancelledFallbackCount: body.cancelledFallbackCount,
        migratedBookings: body.migratedBookings,
        notifications: Array.isArray(body.notifications)
          ? body.notifications
          : [],
      };

      setConfirmation(confirmed);
      setPreview(null);
      if (confirmed.holiday) {
        setHolidays((prev) =>
          [confirmed.holiday, ...prev].sort((a, b) =>
            b.from.localeCompare(a.from),
          ),
        );
      }
    } catch {
      setError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটি। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : 'Network error while confirming leave. Your inputs are preserved.',
      );
    } finally {
      setSubmittingAction(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Calm Ink Teal & White Header */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-white">
            <CalendarOff className="h-5 w-5" aria-hidden={true} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {locale === 'bn'
                ? 'ছুটি ও চেম্বার বন্ধের ক্যালেন্ডার'
                : 'Leave & Holiday Calendar'}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {locale === 'bn'
                ? 'ছুটি নিশ্চিত করার আগে প্রভাবিত রোগীর সংখ্যা দেখুন—পরবর্তী সেশনে স্থানান্তর অথবা বাতিল করে এসএমএস পাঠান।'
                : 'Preview affected sessions and bookings first, then choose to migrate patients to the next open session or cancel with SMS notice.'}
            </p>
          </div>
        </div>

        <Link
          href="/panel/schedule"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <CalendarClock className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>
            {locale === 'bn' ? 'সাপ্তাহিক সময়সূচি' : 'Weekly Schedule'}
          </span>
        </Link>
      </section>

      {/* Main 2-Column Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Leave Planner, Impact Preview & SMS Confirmation */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
            <h2 className="text-lg font-bold text-foreground">
              {locale === 'bn'
                ? 'নতুন ছুটি বা চেম্বার বন্ধ ঘোষণা'
                : 'Schedule Chamber Leave'}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'ধাপ ১: তারিখ ও নোটিশ লিখে প্রভাবিত বুকিং প্রিভিউ করুন। ধাপ ২: স্থানান্তর বা বাতিল নিশ্চিত করুন।'
                : 'Step 1: Preview impacted sessions and bookings. Step 2: Confirm Migrate or Cancel with SMS notification.'}
            </p>

            <form
              data-testid="leave-form"
              onSubmit={(e) => void handlePreview(e)}
              className="mt-4 space-y-4"
            >
              <div>
                <label
                  htmlFor="leave-chamber"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'চেম্বারের আওতা' : 'Chamber Scope'}
                </label>
                <select
                  id="leave-chamber"
                  value={chamberScope}
                  onChange={(e) => {
                    setChamberScope(e.target.value);
                    setPreview(null);
                  }}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <option value="all">
                    {locale === 'bn'
                      ? 'সব চেম্বার (সম্পূর্ণ ছুটি)'
                      : 'All Chambers (Full Leave)'}
                  </option>
                  {chambers.map((chamber) => (
                    <option key={chamber.id} value={chamber.id}>
                      {chamber.name[locale]} ({chamber.area[locale]})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="leave-from"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'শুরুর তারিখ' : 'From Date'}
                  </label>
                  <input
                    id="leave-from"
                    type="date"
                    value={fromDate}
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      if (e.target.value > toDate) {
                        setToDate(e.target.value);
                      }
                      setPreview(null);
                    }}
                    required
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="leave-to"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'শেষ তারিখ' : 'To Date'}
                  </label>
                  <input
                    id="leave-to"
                    type="date"
                    value={toDate}
                    onChange={(e) => {
                      setToDate(e.target.value);
                      setPreview(null);
                    }}
                    required
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="leave-message-en"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'নোটিশ (ইংরেজি)' : 'Notice (English)'}
                </label>
                <input
                  id="leave-message-en"
                  type="text"
                  value={messageEn}
                  onChange={(e) => setMessageEn(e.target.value)}
                  required
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="leave-message-bn"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'নোটিশ (বাংলা)' : 'Notice (Bangla)'}
                </label>
                <input
                  id="leave-message-bn"
                  type="text"
                  value={messageBn}
                  onChange={(e) => setMessageBn(e.target.value)}
                  required
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>

              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#B3261E]/35 bg-[#FDECEC] p-3 text-xs font-medium text-[var(--danger)]"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden={true}
                  />
                  <span>{error}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={isPreviewing || submittingAction !== null}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              >
                {isPreviewing ? (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin"
                    aria-hidden={true}
                  />
                ) : (
                  <Eye className="h-4 w-4 shrink-0" aria-hidden={true} />
                )}
                <span>
                  {locale === 'bn'
                    ? 'প্রভাবিত বুকিং দেখুন'
                    : 'Preview Affected Bookings'}
                </span>
              </button>
            </form>
          </section>

          {/* Step 2: Impact Preview & Migrate vs Cancel Decision */}
          {preview ? (
            <section
              data-testid="leave-preview-panel"
              className="space-y-4 rounded-2xl border border-primary/40 bg-surface p-5 shadow-xs sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-foreground">
                  {locale === 'bn'
                    ? 'প্রভাবিত সেশন ও বুকিং প্রিভিউ'
                    : 'Affected Bookings Preview'}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D99B26] bg-[var(--warning)] px-3 py-1 text-xs font-semibold text-[var(--foreground)]">
                  <AlertTriangle
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden={true}
                  />
                  <span>
                    {locale === 'bn'
                      ? 'নিশ্চিতকরণের অপেক্ষায়'
                      : 'Awaiting Confirmation'}
                  </span>
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-muted/60 p-4">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {locale === 'bn'
                      ? 'প্রভাবিত রোগীর বুকিং'
                      : 'Affected Patient Bookings'}
                  </p>
                  <p
                    data-testid="leave-affected-count"
                    className="mt-1 text-3xl font-bold tabular-nums text-foreground"
                  >
                    {formatDigits(preview.affectedCount, locale)}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-muted/60 p-4">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {locale === 'bn'
                      ? 'প্রভাবিত চেম্বার সেশন'
                      : 'Affected Sessions'}
                  </p>
                  <p className="mt-1 text-3xl font-bold tabular-nums text-foreground">
                    {formatDigits(preview.affectedSessionCount, locale)}
                  </p>
                </div>
              </div>

              <div data-testid="leave-affected-sessions" className="space-y-2">
                <h3 className="text-xs font-semibold text-muted-foreground">
                  {locale === 'bn'
                    ? 'প্রভাবিত সেশনের তালিকা'
                    : 'Sessions in Selected Leave Window'}
                </h3>
                {preview.affectedSessions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-background p-4 text-xs text-muted-foreground">
                    {locale === 'bn'
                      ? 'এই তারিখ সীমায় কোনো সক্রিয় সেশন নেই। ছুটি সংরক্ষণ করলে নতুন সেশন তৈরি হওয়া বন্ধ থাকবে।'
                      : 'No active sessions currently exist in this date range. Saving leave will prevent future sessions during these dates.'}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {preview.affectedSessions.map((sess) => {
                      const chamber = chamberMap.get(sess.chamberId);
                      return (
                        <li
                          key={sess.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">
                              {chamber?.name[locale] ?? sess.chamberId}
                            </p>
                            <p className="text-xs tabular-nums text-muted-foreground">
                              {formatDateLabel(sess.date, locale)} ·{' '}
                              {formatTime12h(sess.startTime, locale)} –{' '}
                              {formatTime12h(sess.endTime, locale)}
                            </p>
                          </div>
                          {typeof sess.bookedCount === 'number' ? (
                            <span className="rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums text-foreground">
                              {locale === 'bn'
                                ? `${formatDigits(sess.bookedCount, 'bn')}টি সক্রিয় বুকিং`
                                : `${sess.bookedCount} active booking(s)`}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void handleConfirmLeave('migrate_and_notify')}
                  disabled={submittingAction !== null}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                >
                  {submittingAction === 'migrate_and_notify' ? (
                    <Loader2
                      className="h-4 w-4 shrink-0 animate-spin"
                      aria-hidden={true}
                    />
                  ) : (
                    <ArrowRightLeft
                      className="h-4 w-4 shrink-0"
                      aria-hidden={true}
                    />
                  )}
                  <span>
                    {locale === 'bn'
                      ? 'বুকিং স্থানান্তর ও এসএমএস পাঠান'
                      : 'Migrate Bookings & Notify'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleConfirmLeave('cancel_and_notify')}
                  disabled={submittingAction !== null}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-[var(--danger)] bg-[#FDECEC] px-4 py-2.5 text-sm font-semibold text-[var(--danger)] transition-colors hover:bg-[var(--danger)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                >
                  {submittingAction === 'cancel_and_notify' ? (
                    <Loader2
                      className="h-4 w-4 shrink-0 animate-spin"
                      aria-hidden={true}
                    />
                  ) : (
                    <XCircle
                      className="h-4 w-4 shrink-0"
                      aria-hidden={true}
                    />
                  )}
                  <span>
                    {locale === 'bn'
                      ? 'বুকিং বাতিল ও এসএমএস পাঠান'
                      : 'Cancel Bookings & Notify'}
                  </span>
                </button>
              </div>
            </section>
          ) : null}

          {/* Step 3: Confirmation & Simulated SMS Notices */}
          {confirmation ? (
            <section
              data-testid="leave-sms-summary"
              className="space-y-4 rounded-2xl border border-[#2E7D4F]/35 bg-surface p-5 shadow-xs sm:p-6"
            >
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-[#2E7D4F]/30 bg-[#E8F5EE] p-3.5 text-sm font-medium text-[var(--success)]"
              >
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden={true}
                />
                <div className="space-y-0.5">
                  <p className="font-bold">
                    {confirmation.action === 'migrate_and_notify'
                      ? locale === 'bn'
                        ? 'ছুটি সংরক্ষিত হয়েছে এবং সক্রিয় বুকিং পরবর্তী সেশনে স্থানান্তরিত হয়েছে।'
                        : 'Leave confirmed and active bookings migrated to the next open session.'
                      : locale === 'bn'
                        ? 'ছুটি সংরক্ষিত হয়েছে এবং প্রভাবিত বুকিং বাতিল করা হয়েছে।'
                        : 'Leave confirmed and affected bookings cancelled.'}
                  </p>
                  <p className="text-xs tabular-nums">
                    {confirmation.action === 'migrate_and_notify'
                      ? locale === 'bn'
                        ? `স্থানান্তরিত: ${formatDigits(confirmation.migratedCount ?? confirmation.affectedCount, 'bn')} · এসএমএস কিউ: ${formatDigits(confirmation.notifications.length, 'bn')}`
                        : `Migrated: ${confirmation.migratedCount ?? confirmation.affectedCount} · Queued SMS notices: ${confirmation.notifications.length}`
                      : locale === 'bn'
                        ? `বাতিলকৃত বুকিং: ${formatDigits(confirmation.affectedCount, 'bn')} · এসএমএস কিউ: ${formatDigits(confirmation.notifications.length, 'bn')}`
                        : `Cancelled bookings: ${confirmation.affectedCount} · Queued SMS notices: ${confirmation.notifications.length}`}
                  </p>
                </div>
              </div>

              {confirmation.notifications.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <MessageSquare
                      className="h-4 w-4 shrink-0 text-primary"
                      aria-hidden={true}
                    />
                    <h3 className="text-sm font-bold text-foreground">
                      {locale === 'bn'
                        ? 'সিমুলেটেড এসএমএস নোটিশ আউটবক্স'
                        : 'Simulated SMS Notification Outbox'}
                    </h3>
                  </div>

                  <ul className="space-y-2">
                    {confirmation.notifications.map((notice) => (
                      <li
                        key={notice.id}
                        className="rounded-xl border border-border bg-background p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold tabular-nums text-foreground">
                            {notice.recipientPhone}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-primary">
                            <MessageSquare
                              className="h-3 w-3 shrink-0"
                              aria-hidden={true}
                            />
                            <span>
                              {notice.template === 'holiday_rescheduled'
                                ? locale === 'bn'
                                  ? 'পুনঃনির্ধারিত এসএমএস'
                                  : 'Rescheduled SMS'
                                : locale === 'bn'
                                  ? 'বাতিল এসএমএস'
                                  : 'Cancellation SMS'}
                            </span>
                          </span>
                        </div>
                        <p className="mt-1.5 text-muted-foreground">
                          {notice.message}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>

        {/* Right: Scheduled Leave & Holiday History */}
        <section
          data-testid="holidays-list"
          className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6 lg:col-span-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-foreground">
              {locale === 'bn'
                ? 'নির্ধারিত ছুটি ও বন্ধের তালিকা'
                : 'Scheduled Leave & Holidays'}
            </h2>
            <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
              {formatDigits(holidays.length, locale)}
            </span>
          </div>

          {holidays.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-background p-6 text-center text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'এখনো কোনো ছুটি নির্ধারণ করা হয়নি।'
                : 'No leave windows recorded yet.'}
            </p>
          ) : (
            <ul className="space-y-3">
              {holidays.map((holiday) => {
                const chamber = holiday.chamberId
                  ? chamberMap.get(holiday.chamberId)
                  : null;
                return (
                  <li
                    key={holiday.id}
                    className="space-y-2 rounded-xl border border-border bg-background p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold tabular-nums text-foreground">
                        {formatDateLabel(holiday.from, locale)}
                        {holiday.to !== holiday.from
                          ? ` – ${formatDateLabel(holiday.to, locale)}`
                          : ''}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                        <Building2
                          className="h-3 w-3 shrink-0 text-primary"
                          aria-hidden={true}
                        />
                        <span>
                          {chamber
                            ? chamber.name[locale]
                            : locale === 'bn'
                              ? 'সব চেম্বার'
                              : 'All Chambers'}
                        </span>
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      {holiday.message[locale]}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

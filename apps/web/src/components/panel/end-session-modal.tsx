'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import type { Appointment, AppointmentStatus, Session } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  formatTime12h,
} from '@/components/site/formatters';

type SettlementAction = 'no_show' | 'cancelled' | 'reschedule' | 'done';

const UNSETTLED_STATUSES: readonly AppointmentStatus[] = [
  'booked',
  'arrived',
  'in_consultation',
  'skipped',
];

export interface EndSessionModalProps {
  isOpen: boolean;
  session: Session;
  appointments: Appointment[];
  upcomingOpenSessions: Session[];
  cashVisible: boolean;
  onClose: () => void;
  onEnded: () => void;
}

/**
 * End-of-day reconciliation modal requiring explicit settlement of all remaining patients and counted cash variance check.
 */
export function EndSessionModal({
  isOpen,
  session,
  appointments,
  upcomingOpenSessions,
  cashVisible,
  onClose,
  onEnded,
}: EndSessionModalProps) {
  const { locale } = useI18n();

  const unsettledAppointments = useMemo(
    () =>
      appointments.filter((a) => UNSETTLED_STATUSES.includes(a.status)),
    [appointments],
  );

  const sameChamberFutureSessions = useMemo(
    () =>
      upcomingOpenSessions.filter(
        (s) => s.id !== session.id && s.chamberId === session.chamberId && s.status === 'open',
      ),
    [upcomingOpenSessions, session.id, session.chamberId],
  );

  const [settlements, setSettlements] = useState<
    Record<string, { action: SettlementAction | ''; targetSessionId: string }>
  >({});
  const [countedCashInput, setCountedCashInput] = useState<string>(
    session.expectedCash !== undefined ? String(session.expectedCash) : '0',
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setSettlements({});
    setNotes('');
    setErrorMessage(null);
  }, [session.id]);

  useEffect(() => {
    if (!isOpen) return;
    setCountedCashInput(
      session.expectedCash !== undefined ? String(session.expectedCash) : '0',
    );
    setErrorMessage(null);
  }, [isOpen, session.id, session.expectedCash]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const expectedCash = session.expectedCash ?? 0;
  const parsedCounted = Number(countedCashInput);
  const countedCash =
    Number.isFinite(parsedCounted) && parsedCounted >= 0 ? parsedCounted : 0;
  const cashVariance = countedCash - expectedCash;

  function setSettlementAction(
    appointmentId: string,
    action: SettlementAction | '',
  ) {
    setSettlements((prev) => ({
      ...prev,
      [appointmentId]: {
        action,
        targetSessionId:
          prev[appointmentId]?.targetSessionId ||
          sameChamberFutureSessions[0]?.id ||
          '',
      },
    }));
  }

  function setTargetSession(appointmentId: string, targetSessionId: string) {
    setSettlements((prev) => ({
      ...prev,
      [appointmentId]: {
        action: prev[appointmentId]?.action ?? 'reschedule',
        targetSessionId,
      },
    }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const missing = unsettledAppointments.filter(
      (apt) => !settlements[apt.id]?.action,
    );
    if (missing.length > 0) {
      setErrorMessage(
        locale === 'bn'
          ? 'সেশন শেষ করার আগে অবশিষ্ট প্রতিটি রোগীর জন্য একটি পদক্ষেপ নির্বাচন করুন।'
          : 'Please select an action for every remaining patient before ending the session.',
      );
      return;
    }

    if (cashVisible && (!Number.isFinite(parsedCounted) || parsedCounted < 0)) {
      setErrorMessage(
        locale === 'bn'
          ? 'সঠিক গণনাকৃত নগদ পরিমাণ লিখুন (০ বা তার বেশি)।'
          : 'Enter a valid counted cash amount (0 or greater).',
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        countedCash: cashVisible ? countedCash : 0,
        settlements: unsettledAppointments.map((apt) => {
          const entry = settlements[apt.id]!;
          return {
            appointmentId: apt.id,
            action: entry.action as SettlementAction,
            ...(entry.action === 'reschedule' && entry.targetSessionId
              ? { targetSessionId: entry.targetSessionId }
              : {}),
          };
        }),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };

      const res = await fetch(`/api/v1/panel/sessions/${session.id}/end`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        error?: { message?: string };
      };

      if (!res.ok) {
        setErrorMessage(
          data.error?.message ??
            (locale === 'bn'
              ? 'সেশন শেষ করা যায়নি।'
              : 'Could not end session.'),
        );
        return;
      }

      setSettlements({});
      setNotes('');
      onEnded();
    } catch {
      setErrorMessage(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে সেশন শেষ করা যায়নি।'
          : 'Network error while ending session. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B3B40]/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="end-session-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-border bg-surface p-5 shadow-lg sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-primary">
              <Lock className="h-5 w-5" aria-hidden={true} />
            </span>
            <div>
              <h2
                id="end-session-modal-title"
                className="text-lg font-bold text-foreground"
              >
                {locale === 'bn'
                  ? 'সেশন সমাপ্তি ও ক্যাশ হিসাব'
                  : 'End Session & Reconciliation'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {formatDateLabel(session.date, locale)} ·{' '}
                {formatTime12h(session.startTime, locale)} –{' '}
                {formatTime12h(session.endTime, locale)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={locale === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border bg-surface text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="h-5 w-5" aria-hidden={true} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-5">
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2.5 text-sm text-[var(--danger)]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden={true}
              />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground">
                {locale === 'bn'
                  ? `অমীমাংসিত রোগী (${formatDigits(unsettledAppointments.length, locale)})`
                  : `Remaining Unsettled Patients (${unsettledAppointments.length})`}
              </h3>
              {unsettledAppointments.length === 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F5EE] px-2.5 py-1 text-xs font-semibold text-[var(--success)]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden={true} />
                  <span>
                    {locale === 'bn' ? 'সব রোগী সম্পন্ন' : 'All settled'}
                  </span>
                </span>
              ) : null}
            </div>

            {unsettledAppointments.length > 0 ? (
              <div className="divide-y divide-border rounded-xl border border-border bg-muted/30">
                {unsettledAppointments.map((apt) => {
                  const selected = settlements[apt.id]?.action ?? '';
                  const targetSessionId =
                    settlements[apt.id]?.targetSessionId ?? '';

                  return (
                    <div
                      key={apt.id}
                      className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-foreground tabular-nums">
                            #{formatDigits(apt.serial, locale)}
                          </span>
                          <span className="truncate text-sm font-semibold text-foreground">
                            {apt.patientSnapshot.name}
                          </span>
                          <StatusBadge status={apt.status} locale={locale} />
                        </div>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {apt.patientSnapshot.phone}
                        </p>
                      </div>

                      <div className="flex flex-col gap-2 sm:min-w-[230px]">
                        <select
                          aria-label={
                            locale === 'bn'
                              ? `সিরিয়াল #${apt.serial} পদক্ষেপ`
                              : `Settlement action for serial #${apt.serial}`
                          }
                          value={selected}
                          onChange={(e) =>
                            setSettlementAction(
                              apt.id,
                              e.target.value as SettlementAction | '',
                            )
                          }
                          className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <option value="">
                            {locale === 'bn'
                              ? 'পদক্ষেপ নির্বাচন করুন...'
                              : 'Select settlement...'}
                          </option>
                          {apt.status === 'in_consultation' ? (
                            <option value="done">
                              {locale === 'bn'
                                ? 'সম্পন্ন (দেখা শেষ)'
                                : 'Mark Done'}
                            </option>
                          ) : null}
                          <option value="no_show">
                            {locale === 'bn' ? 'অনুপস্থিত (No Show)' : 'No Show'}
                          </option>
                          <option value="cancelled">
                            {locale === 'bn' ? 'বাতিল করুন' : 'Cancel Serial'}
                          </option>
                          <option
                            value="reschedule"
                            disabled={sameChamberFutureSessions.length === 0}
                          >
                            {sameChamberFutureSessions.length > 0
                              ? locale === 'bn'
                                ? 'পরবর্তী সেশনে স্থানান্তর'
                                : 'Reschedule to Next Session'
                              : locale === 'bn'
                                ? 'স্থানান্তর (কোনো খোলা সেশন নেই)'
                                : 'Reschedule (No open session)'}
                          </option>
                        </select>

                        {selected === 'reschedule' &&
                        sameChamberFutureSessions.length > 1 ? (
                          <select
                            aria-label={
                              locale === 'bn'
                                ? `সিরিয়াল #${apt.serial} লক্ষ্য সেশন`
                                : `Target session for serial #${apt.serial}`
                            }
                            value={targetSessionId}
                            onChange={(e) =>
                              setTargetSession(apt.id, e.target.value)
                            }
                            className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            {sameChamberFutureSessions.map((target) => (
                              <option key={target.id} value={target.id}>
                                {formatDateLabel(target.date, locale)} ·{' '}
                                {formatTime12h(target.startTime, locale)}
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </section>

          {cashVisible ? (
            <section className="rounded-xl border border-border bg-muted/40 p-4">
              <div className="flex items-center gap-2">
                <Banknote
                  className="h-4 w-4 text-primary"
                  aria-hidden={true}
                />
                <h3 className="text-sm font-bold text-foreground">
                  {locale === 'bn'
                    ? 'নগদ ক্যাশ ড্রয়ার মিলানো'
                    : 'Cash Drawer Reconciliation'}
                </h3>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-muted-foreground">
                    {locale === 'bn' ? 'সিস্টেমে প্রত্যাশিত' : 'Expected Cash'}
                  </p>
                  <p className="mt-1 text-lg font-bold text-foreground tabular-nums">
                    {formatBdt(expectedCash, locale)}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="end-counted-cash"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'গণনাকৃত নগদ (৳)' : 'Counted Cash (BDT)'}
                  </label>
                  <input
                    id="end-counted-cash"
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={countedCashInput}
                    onChange={(e) => setCountedCashInput(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-base font-semibold text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-muted-foreground">
                    {locale === 'bn' ? 'পার্থক্য (Variance)' : 'Cash Variance'}
                  </p>
                  <p
                    data-testid="cash-variance-value"
                    className={`mt-1 flex items-center gap-1.5 text-lg font-bold tabular-nums ${
                      cashVariance === 0
                        ? 'text-[var(--success)]'
                        : cashVariance > 0
                          ? 'text-primary'
                          : 'text-[var(--danger)]'
                    }`}
                  >
                    {cashVariance === 0 ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden={true} />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden={true} />
                    )}
                    <span>
                      {cashVariance > 0 ? '+' : cashVariance < 0 ? '-' : ''}
                      {formatBdt(Math.abs(cashVariance), locale)}
                    </span>
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          <div>
            <label
              htmlFor="end-session-notes"
              className="block text-xs font-semibold text-foreground"
            >
              {locale === 'bn'
                ? 'সমাপনী নোট (ঐচ্ছিক)'
                : 'Closing Notes (Optional)'}
            </label>
            <textarea
              id="end-session-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                locale === 'bn'
                  ? 'ক্যাশ পার্থক্য বা সেশন সংক্রান্ত মন্তব্য...'
                  : 'Optional note about drawer variance or handoff...'
              }
              className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {locale === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
                  <span>
                    {locale === 'bn' ? 'সমাপ্ত হচ্ছে...' : 'Ending Session...'}
                  </span>
                </>
              ) : (
                <span>
                  {locale === 'bn'
                    ? 'সেশন সমাপ্ত নিশ্চিত করুন'
                    : 'Confirm End Session'}
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

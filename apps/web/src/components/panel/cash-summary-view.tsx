'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BadgePercent,
  Banknote,
  Building2,
  CheckCircle2,
  Download,
  Loader2,
  Lock,
  Receipt,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {
  Chamber,
  LocalizedText,
  SessionStatus,
  VisitType,
} from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { SessionStatusBadge } from '@/components/site/booking-mode-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  formatTime12h,
  getDhakaTodayDate,
} from '@/components/site/formatters';
import type { Actor } from '@/server/adapters/types';

export interface CashSummarySessionRow {
  sessionId: string;
  status: SessionStatus;
  expectedCash: number;
  countedCash: number | null;
  cashVariance: number | null;
  startTime?: string;
  endTime?: string;
}

export interface CashSummaryChamberBreakdown {
  chamberId: string;
  chamberName: LocalizedText;
  collected: number;
  discount: number;
  paymentCount: number;
  freeVisitsCount?: number;
  sessions: CashSummarySessionRow[];
}

export interface CashSummaryPaymentRow {
  id: string;
  chamberId: string;
  sessionId: string;
  appointmentId: string;
  amount: number;
  visitType: VisitType;
  discountAmount: number;
  discountReason?: string;
  receivedBy: string;
  createdAt: string;
  serial: number | null;
  patientName: string | null;
}

export interface CashSummaryData {
  date: string;
  totalCollected: number;
  totalDiscount: number;
  paymentCount: number;
  freeVisitsCount?: number;
  byChamber: CashSummaryChamberBreakdown[];
  payments: CashSummaryPaymentRow[];
}

export interface CashSummaryViewProps {
  actor: Actor;
  canViewCash: boolean;
  initialSummary: CashSummaryData | null;
  chambers: Chamber[];
  initialDate?: string;
  initialChamberId?: string | null;
}

function getVisitTypeLabel(visitType: VisitType, locale: 'en' | 'bn'): string {
  const labels: Record<VisitType, { en: string; bn: string }> = {
    new: { en: 'New', bn: 'নতুন' },
    follow_up: { en: 'Follow-up', bn: 'ফলো-আপ' },
    report: { en: 'Report', bn: 'রিপোর্ট' },
  };
  return labels[visitType][locale];
}

/**
 * Permission-gated daily cash reconciliation view with per-chamber breakdown,
 * discount log, closing variance table, and UTF-8 BOM CSV export.
 */
export function CashSummaryView({
  actor,
  canViewCash,
  initialSummary,
  chambers,
  initialDate,
  initialChamberId = '',
}: CashSummaryViewProps) {
  const { locale } = useI18n();
  const defaultDate = initialDate ?? getDhakaTodayDate();

  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [selectedChamberId, setSelectedChamberId] = useState(
    initialChamberId ?? '',
  );
  const [summary, setSummary] = useState<CashSummaryData | null>(
    canViewCash ? initialSummary : null,
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedDate(defaultDate);
    setSelectedChamberId(initialChamberId ?? '');
    setSummary(canViewCash ? initialSummary : null);
    setErrorMsg(null);
  }, [defaultDate, initialChamberId, initialSummary, canViewCash]);

  if (!canViewCash) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-border bg-surface p-6 text-center shadow-xs sm:p-8">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-primary">
          <Lock className="h-6 w-6" aria-hidden={true} />
        </span>
        <h1 className="mt-4 text-xl font-bold text-foreground">
          {locale === 'bn'
            ? 'ক্যাশ সারাংশ সীমাবদ্ধ'
            : 'Cash Summary Restricted'}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {locale === 'bn'
            ? 'সহকারী অ্যাকাউন্টের জন্য দৈনিক ক্যাশ ও আয়ের হিসাব দেখা অনুমোদিত নয়। প্রয়োজনে চিকিৎসকের সাথে যোগাযোগ করুন।'
            : 'Daily cash totals and revenue reconciliation are hidden for assistant accounts by doctor settings.'}
        </p>
        <div className="mt-5 flex justify-center">
          <Link
            href="/panel/today"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>
              {locale === 'bn' ? 'আজকের কিউতে ফিরুন' : 'Back to Today Queue'}
            </span>
          </Link>
        </div>
      </section>
    );
  }

  const allowedChambers = chambers.filter((c) =>
    actor.role === 'assistant' ? actor.chamberIds.includes(c.id) : true,
  );
  const chamberMap = new Map(allowedChambers.map((c) => [c.id, c]));

  async function fetchCashSummary(dateValue: string, chamberValue: string) {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({ date: dateValue });
      if (chamberValue) {
        params.set('chamberId', chamberValue);
      }
      const res = await fetch(`/api/v1/panel/cash?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = (await res.json()) as {
        summary?: CashSummaryData;
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorMsg(
          data.error?.message ??
            (locale === 'bn'
              ? 'ক্যাশ সারাংশ লোড করা যায়নি।'
              : 'Failed to load cash summary.'),
        );
        return;
      }
      if (data.summary) {
        setSummary(data.summary);
      }
    } catch {
      setErrorMsg(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে ক্যাশ তথ্য লোড হয়নি।'
          : 'Network error while refreshing cash summary.',
      );
    } finally {
      setLoading(false);
    }
  }

  function handleFilterSubmit(e: FormEvent) {
    e.preventDefault();
    void fetchCashSummary(selectedDate, selectedChamberId);
  }

  const freeVisitsCount =
    summary?.freeVisitsCount ??
    summary?.payments.filter((p) => p.amount === 0).length ??
    0;

  const discountedPayments =
    summary?.payments.filter((p) => p.discountAmount > 0) ?? [];

  const sessionRows =
    summary?.byChamber.flatMap((chamberItem) =>
      chamberItem.sessions.map((session) => ({
        ...session,
        chamberId: chamberItem.chamberId,
        chamberName: chamberItem.chamberName,
      })),
    ) ?? [];

  const exportParams = new URLSearchParams({
    type: 'cash',
    date: summary?.date ?? selectedDate,
  });
  if (selectedChamberId) {
    exportParams.set('chamberId', selectedChamberId);
  }
  const exportHref = `/api/v1/panel/export/csv?${exportParams.toString()}`;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">
              {locale === 'bn'
                ? 'দৈনিক ক্যাশ সারাংশ ও হিসাব মিলানো'
                : 'Daily Cash Summary & Reconciliation'}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'চেম্বারভিত্তিক আদায়, ছাড়ের লগ, ফ্রি ভিজিট ও সেশন শেষে ক্যাশ পার্থক্য দেখুন।'
                : 'Review collected fees, discounts, free visits, closing variance, and export CSV.'}
            </p>
          </div>

          <a
            href={exportHref}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'সিএসভি এক্সপোর্ট' : 'Export CSV'}</span>
          </a>
        </div>

        <form
          onSubmit={handleFilterSubmit}
          className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3 sm:items-end"
        >
          <div>
            <label
              htmlFor="cash-filter-date"
              className="mb-1 block text-xs font-semibold text-foreground"
            >
              {locale === 'bn' ? 'তারিখ (ঢাকা সময়)' : 'Date (Asia/Dhaka)'}
            </label>
            <input
              id="cash-filter-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
          </div>

          <div>
            <label
              htmlFor="cash-filter-chamber"
              className="mb-1 block text-xs font-semibold text-foreground"
            >
              {locale === 'bn' ? 'চেম্বার ফিল্টার' : 'Chamber'}
            </label>
            <select
              id="cash-filter-chamber"
              value={selectedChamberId}
              onChange={(e) => setSelectedChamberId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <option value="">
                {locale === 'bn' ? 'সকল অনুমোদিত চেম্বার' : 'All Assigned Chambers'}
              </option>
              {allowedChambers.map((chamber) => (
                <option key={chamber.id} value={chamber.id}>
                  {chamber.name[locale]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-muted px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 sm:w-auto"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden={true} />
              )}
              <span>{locale === 'bn' ? 'তালিকা হালনাগাদ' : 'Apply Filter'}</span>
            </button>
          </div>
        </form>

        {errorMsg ? (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2.5 text-sm font-medium text-[var(--danger)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{errorMsg}</span>
          </div>
        ) : null}
      </section>

      {summary ? (
        <>
          {/* KPI Summary Cards */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                <span>
                  {locale === 'bn' ? 'মোট আদায়' : 'Total Collected'}
                </span>
                <Banknote className="h-4 w-4 text-primary" aria-hidden={true} />
              </div>
              <p
                data-testid="cash-total-collected"
                className="mt-2 text-2xl font-extrabold text-foreground tabular-nums"
              >
                {summary.totalCollected === 0
                  ? formatDigits('৳0', locale)
                  : formatBdt(summary.totalCollected, locale)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                {formatDateLabel(summary.date, locale)} ·{' '}
                {formatDigits(summary.paymentCount, locale)}{' '}
                {locale === 'bn' ? 'টি রসিদ' : 'receipts'}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                <span>
                  {locale === 'bn' ? 'মোট ছাড়' : 'Total Discounts'}
                </span>
                <BadgePercent className="h-4 w-4 text-primary" aria-hidden={true} />
              </div>
              <p
                data-testid="cash-total-discount"
                className="mt-2 text-2xl font-extrabold text-foreground tabular-nums"
              >
                {summary.totalDiscount === 0
                  ? formatDigits('৳0', locale)
                  : formatBdt(summary.totalDiscount, locale)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                {formatDigits(discountedPayments.length, locale)}{' '}
                {locale === 'bn' ? 'টি ছাড়কৃত ভিজিট' : 'discounted entries'}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                <span>{locale === 'bn' ? 'ফ্রি ভিজিট' : 'Free Visits'}</span>
                <Sparkles className="h-4 w-4 text-primary" aria-hidden={true} />
              </div>
              <p
                data-testid="cash-free-visits"
                className="mt-2 text-2xl font-extrabold text-foreground tabular-nums"
              >
                {formatDigits(freeVisitsCount, locale)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {locale === 'bn'
                  ? '৭ দিনের মধ্যে ফ্রি রিপোর্ট বা মওকুফ'
                  : 'Free reports or waived fees'}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                <span>
                  {locale === 'bn' ? 'সক্রিয় / সমাপ্ত সেশন' : 'Sessions Tracked'}
                </span>
                <Receipt className="h-4 w-4 text-primary" aria-hidden={true} />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-foreground tabular-nums">
                {formatDigits(sessionRows.length, locale)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                {formatDigits(
                  sessionRows.filter((s) => s.status === 'ended').length,
                  locale,
                )}{' '}
                {locale === 'bn' ? 'টি সেশন সমাপ্ত' : 'closed for settlement'}
              </p>
            </div>
          </section>

          {/* Per-Chamber Breakdown Cards */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-foreground sm:text-lg">
              {locale === 'bn'
                ? 'চেম্বারভিত্তিক বিভাজন'
                : 'Per-Chamber Breakdown'}
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {summary.byChamber.map((item) => (
                <article
                  key={item.chamberId}
                  className="rounded-2xl border border-border bg-surface p-4 shadow-xs"
                >
                  <div className="flex items-center gap-2">
                    <Building2
                      className="h-4 w-4 shrink-0 text-primary"
                      aria-hidden={true}
                    />
                    <h3 className="truncate text-sm font-bold text-foreground">
                      {item.chamberName[locale]}
                    </h3>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div className="rounded-xl bg-muted/60 p-2.5">
                      <dt className="text-muted-foreground">
                        {locale === 'bn' ? 'আদায়' : 'Collected'}
                      </dt>
                      <dd className="mt-0.5 text-base font-bold text-foreground">
                        {item.collected === 0
                          ? formatDigits('৳0', locale)
                          : formatBdt(item.collected, locale)}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-muted/60 p-2.5">
                      <dt className="text-muted-foreground">
                        {locale === 'bn' ? 'ছাড়' : 'Discounts'}
                      </dt>
                      <dd className="mt-0.5 text-base font-bold text-foreground">
                        {item.discount === 0
                          ? formatDigits('৳0', locale)
                          : formatBdt(item.discount, locale)}
                      </dd>
                    </div>
                  </dl>

                  <p className="mt-2.5 text-xs text-muted-foreground tabular-nums">
                    {formatDigits(item.paymentCount, locale)}{' '}
                    {locale === 'bn' ? 'টি পেমেন্ট' : 'payments'} ·{' '}
                    {formatDigits(item.sessions.length, locale)}{' '}
                    {locale === 'bn' ? 'টি সেশন' : 'sessions'}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* Closing Variance Table */}
          <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="text-base font-bold text-foreground sm:text-lg">
              {locale === 'bn'
                ? 'সেশন ক্লোজিং ও ক্যাশ পার্থক্য'
                : 'Session Closing Variance'}
            </h2>

            {sessionRows.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                {locale === 'bn'
                  ? 'এই তারিখে কোনো সেশন পাওয়া যায়নি।'
                  : 'No sessions recorded for the selected date and chamber.'}
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table
                  data-testid="cash-closing-variance-table"
                  className="w-full border-collapse text-left text-sm"
                >
                  <thead>
                    <tr className="border-b border-border bg-muted/60 text-xs font-semibold text-foreground">
                      <th className="px-3 py-2.5">
                        {locale === 'bn' ? 'চেম্বার ও সময়' : 'Chamber & Session'}
                      </th>
                      <th className="px-3 py-2.5">
                        {locale === 'bn' ? 'অবস্থা' : 'Status'}
                      </th>
                      <th className="px-3 py-2.5">
                        {locale === 'bn' ? 'প্রত্যাশিত ক্যাশ' : 'Expected Cash'}
                      </th>
                      <th className="px-3 py-2.5">
                        {locale === 'bn' ? 'গণনাকৃত ক্যাশ' : 'Counted Cash'}
                      </th>
                      <th className="px-3 py-2.5">
                        {locale === 'bn' ? 'পার্থক্য' : 'Variance'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border tabular-nums">
                    {sessionRows.map((row) => {
                      const variance = row.cashVariance;
                      return (
                        <tr key={row.sessionId}>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-foreground">
                              {row.chamberName[locale]}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {row.startTime && row.endTime
                                ? `${formatTime12h(row.startTime, locale)} – ${formatTime12h(row.endTime, locale)}`
                                : row.sessionId}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <SessionStatusBadge
                              status={row.status}
                              locale={locale}
                            />
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-foreground whitespace-nowrap">
                            {row.expectedCash === 0
                              ? formatDigits('৳0', locale)
                              : formatBdt(row.expectedCash, locale)}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-foreground whitespace-nowrap">
                            {row.countedCash === null
                              ? locale === 'bn'
                                ? 'অপেক্ষমাণ'
                                : 'Pending close'
                              : row.countedCash === 0
                                ? formatDigits('৳0', locale)
                                : formatBdt(row.countedCash, locale)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {variance === null ? (
                              <span className="text-xs text-muted-foreground">
                                {locale === 'bn' ? 'চলমান' : 'Open'}
                              </span>
                            ) : variance === 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#2E7D4F]/30 bg-[#E8F5EE] px-2.5 py-1 text-xs font-semibold text-[var(--success)]">
                                <CheckCircle2
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden={true}
                                />
                                {locale === 'bn' ? 'মিল (৳০)' : 'Balanced (৳0)'}
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                                  variance < 0
                                    ? 'border-[#B3261E]/30 bg-[#FDECEC] text-[var(--danger)]'
                                    : 'border-[#D99B26] bg-[var(--warning)] text-[var(--foreground)]'
                                }`}
                              >
                                <AlertTriangle
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden={true}
                                />
                                {variance > 0 ? '+' : '-'}
                                {formatBdt(Math.abs(variance), locale)}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Discount Log & Payment Ledger */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
              <h2 className="text-base font-bold text-foreground sm:text-lg">
                {locale === 'bn' ? 'ছাড়ের লগ' : 'Discount Log'}
              </h2>
              {discountedPayments.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  {locale === 'bn'
                    ? 'এই তারিখে কোনো ফি ছাড় রেকর্ড করা হয়নি।'
                    : 'No fee discounts were recorded on this date.'}
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {discountedPayments.map((payment) => {
                    const chamber = chamberMap.get(payment.chamberId);
                    return (
                      <li
                        key={payment.id}
                        className="rounded-xl border border-border bg-background/60 p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-foreground tabular-nums">
                            {payment.serial !== null
                              ? `#${formatDigits(payment.serial, locale)} · `
                              : ''}
                            {payment.patientName ??
                              (locale === 'bn' ? 'রোগী' : 'Patient')}
                          </span>
                          <span className="inline-flex items-center rounded-full border border-[#D99B26] bg-[var(--warning)] px-2.5 py-0.5 text-xs font-semibold text-[var(--foreground)] tabular-nums">
                            -{formatBdt(payment.discountAmount, locale)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {payment.discountReason ??
                            (locale === 'bn'
                              ? 'কারণ উল্লেখ নেই'
                              : 'No reason specified')}
                          {chamber ? ` · ${chamber.name[locale]}` : ''}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
              <h2 className="text-base font-bold text-foreground sm:text-lg">
                {locale === 'bn' ? 'দৈনিক পেমেন্ট তালিকা' : 'Daily Payment Log'}
              </h2>
              {summary.payments.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  {locale === 'bn'
                    ? 'এই তারিখে কোনো পেমেন্ট রেকর্ড নেই।'
                    : 'No payments recorded on this date.'}
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
                        <th className="px-2.5 py-2">
                          {locale === 'bn' ? 'রোগী' : 'Patient'}
                        </th>
                        <th className="px-2.5 py-2">
                          {locale === 'bn' ? 'ধরন' : 'Type'}
                        </th>
                        <th className="px-2.5 py-2">
                          {locale === 'bn' ? 'আদায়' : 'Amount'}
                        </th>
                        <th className="px-2.5 py-2">
                          {locale === 'bn' ? 'ছাড়' : 'Discount'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border tabular-nums">
                      {summary.payments.map((payment) => (
                        <tr key={payment.id}>
                          <td className="px-2.5 py-2">
                            <p className="font-semibold text-foreground">
                              {payment.serial !== null
                                ? `#${formatDigits(payment.serial, locale)} `
                                : ''}
                              {payment.patientName ?? '—'}
                            </p>
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap text-muted-foreground">
                            {getVisitTypeLabel(payment.visitType, locale)}
                          </td>
                          <td className="px-2.5 py-2 font-bold text-foreground whitespace-nowrap">
                            {formatBdt(payment.amount, locale)}
                          </td>
                          <td className="px-2.5 py-2 text-muted-foreground whitespace-nowrap">
                            {payment.discountAmount > 0
                              ? formatBdt(payment.discountAmount, locale)
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

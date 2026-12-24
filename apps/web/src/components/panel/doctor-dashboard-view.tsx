'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  Loader2,
  Lock,
  Radio,
  RefreshCw,
  Save,
  Stethoscope,
  Users,
} from 'lucide-react';
import type {
  AuditLog,
  BookingMode,
  Doctor,
  LocalizedText,
  Report,
  Session,
  Visit,
  VisitType,
} from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  BookingModeBadge,
  SessionStatusBadge,
} from '@/components/site/booking-mode-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  formatTime12h,
} from '@/components/site/formatters';
import type { Actor } from '@/server/adapters/types';
import { DoctorAccessNotice } from './doctor-access-notice';
import type { TodayWorkspaceData } from './types';

export interface DoctorChamberComparisonRow {
  chamberId: string;
  name: LocalizedText;
  area: LocalizedText;
  bookingMode: BookingMode;
  todayBooked: number;
  todayCapacity: number;
  todayRevenue: number;
}

export interface DoctorRecentVisitRow extends Visit {
  patientName: string | null;
  patientNo: string | null;
}

export interface DoctorRecentReportRow extends Report {
  patientName?: string | null;
  patientNo?: string | null;
}

export interface DoctorOverviewSession extends Session {
  chamberName: LocalizedText | null;
}

export interface DoctorOverviewData {
  today: string;
  doctor: Doctor;
  totals: {
    totalPatients: number;
    todayAppointmentsCount: number;
    todayDoneCount: number;
    todayWaitingCount: number;
    todayRevenue: number;
    totalRevenue: number;
    pendingReportsCount: number;
  };
  todaySessions: DoctorOverviewSession[];
  chambers: DoctorChamberComparisonRow[];
  recentVisits: DoctorRecentVisitRow[];
  recentReports: DoctorRecentReportRow[];
  recentAuditLogs: AuditLog[];
}

export interface DoctorDashboardViewProps {
  actor: Actor;
  initialOverview: DoctorOverviewData;
  initialWorkspace: TodayWorkspaceData;
}

function getVisitTypeLabel(visitType: VisitType, locale: 'en' | 'bn'): string {
  const labels: Record<VisitType, { en: string; bn: string }> = {
    new: { en: 'New Visit', bn: 'নতুন ভিজিট' },
    follow_up: { en: 'Follow-up', bn: 'ফলো-আপ' },
    report: { en: 'Report Review', bn: 'রিপোর্ট দেখা' },
  };
  return labels[visitType][locale];
}

function getAuditActionLabel(action: string, locale: 'en' | 'bn'): string {
  const map: Record<string, { en: string; bn: string }> = {
    queue_next_called: { en: 'Called Next Patient', bn: 'পরবর্তী রোগী ডাকা হয়েছে' },
    queue_undo: { en: 'Undid Queue Action', bn: 'কিউ অ্যাকশন আনডু হয়েছে' },
    payment_recorded: { en: 'Recorded Fee Payment', bn: 'ফি পেমেন্ট রেকর্ড হয়েছে' },
    visit_note_saved: { en: 'Saved Private Visit Note', bn: 'ব্যক্তিগত ভিজিট নোট সংরক্ষিত' },
    appointment_booked: { en: 'New Serial Booked', bn: 'নতুন সিরিয়াল বুক হয়েছে' },
    walk_in_created: { en: 'Walk-in Registered', bn: 'ওয়াক-ইন নিবন্ধিত' },
    session_delayed: { en: 'Session Delay Updated', bn: 'সেশন বিলম্ব আপডেট হয়েছে' },
    session_ended: { en: 'Session Ended & Settled', bn: 'সেশন সমাপ্ত ও হিসাব সম্পন্ন' },
    settings_updated: { en: 'Chamber Settings Updated', bn: 'চেম্বার সেটিংস আপডেট হয়েছে' },
    report_viewed: { en: 'Lab Report Viewed', bn: 'ল্যাব রিপোর্ট দেখা হয়েছে' },
    prescription_captured: { en: 'Prescription Photo Captured', bn: 'প্রেসক্রিপশন ছবি সংরক্ষিত' },
    prescription_viewed: { en: 'Prescription Photo Viewed', bn: 'প্রেসক্রিপশন ছবি দেখা হয়েছে' },
  };
  return map[action]?.[locale] ?? action.replace(/_/g, ' ');
}

function formatReportSize(bytes: number, locale: 'en' | 'bn'): string {
  if (bytes >= 1024 * 1024) {
    const mb = (bytes / (1024 * 1024)).toFixed(1);
    return locale === 'bn' ? `${formatDigits(mb, 'bn')} এমবি` : `${mb} MB`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return locale === 'bn' ? `${formatDigits(kb, 'bn')} কেবি` : `${kb} KB`;
}

/**
 * Calm Ink Teal & White Doctor Analytical Dashboard with zero Coral CTA buttons,
 * live patient funnel, flagged report-visit alerts, multi-chamber comparison,
 * private visit notes editor, and recent audit trail.
 */
export function DoctorDashboardView({
  actor,
  initialOverview,
  initialWorkspace,
}: DoctorDashboardViewProps) {
  const { locale } = useI18n();
  const isDoctor = actor.role === 'doctor' || actor.role === 'super_admin';

  const [overview, setOverview] = useState<DoctorOverviewData>(initialOverview);
  const [workspace, setWorkspace] =
    useState<TodayWorkspaceData>(initialWorkspace);

  useEffect(() => {
    setOverview(initialOverview);
  }, [initialOverview]);

  useEffect(() => {
    setWorkspace(initialWorkspace);
  }, [initialWorkspace]);

  const [sseConnected, setSseConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Private visit note editor state
  const selectableAppointments = useMemo(
    () =>
      workspace.appointments.filter(
        (a) => a.status !== 'cancelled' && a.status !== 'no_show',
      ),
    [workspace.appointments],
  );

  const defaultAppointment = useMemo(
    () =>
      selectableAppointments.find((a) => a.status === 'in_consultation') ??
      selectableAppointments[0] ??
      null,
    [selectableAppointments],
  );

  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>(
    defaultAppointment?.id ?? '',
  );
  const [visitType, setVisitType] = useState<VisitType>(
    defaultAppointment?.visitType ?? 'new',
  );
  const [doctorNote, setDoctorNote] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [noteSuccess, setNoteSuccess] = useState<string | null>(null);
  const [openingReportId, setOpeningReportId] = useState<string | null>(null);
  const [reportViewError, setReportViewError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedAppointmentId && defaultAppointment) {
      setSelectedAppointmentId(defaultAppointment.id);
      setVisitType(defaultAppointment.visitType);
    }
  }, [defaultAppointment, selectedAppointmentId]);

  const refreshDashboard = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [ovRes, wsRes] = await Promise.all([
        fetch('/api/v1/panel/doctor/overview', { cache: 'no-store' }),
        fetch('/api/v1/panel/sessions/today', { cache: 'no-store' }),
      ]);
      if (ovRes.ok) {
        const nextOv = (await ovRes.json()) as DoctorOverviewData;
        if (nextOv && typeof nextOv === 'object' && 'totals' in nextOv) {
          setOverview(nextOv);
        }
      }
      if (wsRes.ok) {
        const nextWs = (await wsRes.json()) as TodayWorkspaceData;
        if (nextWs && Array.isArray(nextWs.appointments)) {
          setWorkspace(nextWs);
        }
      }
    } catch {
      // Preserve existing state smoothly if background refresh fails
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!isDoctor || typeof EventSource === 'undefined') {
      return;
    }

    const source = new EventSource('/api/v1/events/stream');
    const handleLive = () => {
      void refreshDashboard();
    };

    source.addEventListener('connected', () => {
      setSseConnected(true);
    });
    source.addEventListener('queue.updated', handleLive);
    source.addEventListener('session.updated', handleLive);
    source.addEventListener('session.delayed', handleLive);
    source.addEventListener('session.cancelled', handleLive);
    source.addEventListener('session.ended', handleLive);
    source.addEventListener('booking.created', handleLive);
    source.addEventListener('booking.cancelled', handleLive);

    source.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      source.close();
      setSseConnected(false);
    };
  }, [isDoctor, refreshDashboard]);

  if (!isDoctor) {
    return <DoctorAccessNotice />;
  }

  function handleSelectAppointment(nextAptId: string) {
    setSelectedAppointmentId(nextAptId);
    const matched = selectableAppointments.find((a) => a.id === nextAptId);
    if (matched) {
      setVisitType(matched.visitType);
    }
    setNoteError(null);
    setNoteSuccess(null);
  }

  async function handleOpenReport(reportId: string, download = false) {
    setReportViewError(null);
    setOpeningReportId(reportId);
    try {
      const res = await fetch(
        `/api/v1/panel/reports/${encodeURIComponent(reportId)}`,
        { cache: 'no-store' },
      );
      const data = (await res.json()) as {
        signedUrl?: string;
        error?: { message?: string };
      };
      if (!res.ok || !data.signedUrl) {
        setReportViewError(
          data.error?.message ??
            (locale === 'bn'
              ? 'রিপোর্ট দেখার নিরাপদ লিংক তৈরি করা যায়নি।'
              : 'Could not generate a signed link for this report.'),
        );
        return;
      }
      const targetUrl = download
        ? `${data.signedUrl}&download=1`
        : data.signedUrl;
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } catch {
      setReportViewError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটির কারণে রিপোর্ট খোলা যায়নি।'
          : 'Network error while requesting signed report view.',
      );
    } finally {
      setOpeningReportId(null);
    }
  }

  async function handleSaveNote(e: FormEvent) {
    e.preventDefault();
    setNoteError(null);
    setNoteSuccess(null);

    if (!selectedAppointmentId) {
      setNoteError(
        locale === 'bn'
          ? 'অনুগ্রহ করে একটি রোগীর সিরিয়াল নির্বাচন করুন।'
          : 'Please select a patient serial first.',
      );
      return;
    }

    const trimmedNote = doctorNote.trim();
    const trimmedFollowUp = followUpDate.trim();
    if (!trimmedNote && !trimmedFollowUp) {
      setNoteError(
        locale === 'bn'
          ? 'অনুগ্রহ করে ক্লিনিক্যাল নোট অথবা ফলো-আপ তারিখ লিখুন।'
          : 'Enter a private clinical note or a follow-up date before saving.',
      );
      return;
    }

    setIsSavingNote(true);
    try {
      const payload: {
        appointmentId: string;
        visitType: VisitType;
        doctorNote?: string;
        followUpDate?: string;
      } = {
        appointmentId: selectedAppointmentId,
        visitType,
      };
      if (trimmedNote) {
        payload.doctorNote = trimmedNote;
      }
      if (trimmedFollowUp) {
        payload.followUpDate = trimmedFollowUp;
      }

      const response = await fetch('/api/v1/panel/visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await response.json()) as {
        error?: { message?: string };
      };

      if (!response.ok) {
        // Preserve all form inputs on error
        setNoteError(
          body.error?.message ??
            (locale === 'bn'
              ? 'ভিজিট নোট সংরক্ষণ করা যায়নি।'
              : 'Could not save private visit note.'),
        );
        return;
      }

      setNoteSuccess(
        locale === 'bn'
          ? 'ব্যক্তিগত ভিজিট নোট সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Private clinical visit note saved.',
      );
      setDoctorNote('');
      setFollowUpDate('');
      await refreshDashboard();
    } catch {
      // Preserve all form inputs on network failure
      setNoteError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটির কারণে নোট সংরক্ষণ করা যায়নি। আপনার লেখা সংরক্ষিত আছে।'
          : 'Network error while saving note. Your inputs have been preserved.',
      );
    } finally {
      setIsSavingNote(false);
    }
  }

  // Funnel breakdown scoped consistently to the active session's appointments
  const funnelCounts = {
    booked: workspace.appointments.filter((a) => a.status === 'booked').length,
    arrived: workspace.appointments.filter((a) => a.status === 'arrived').length,
    waiting: workspace.appointments.filter(
      (a) =>
        a.status === 'booked' ||
        a.status === 'arrived' ||
        a.status === 'in_consultation',
    ).length,
    done: workspace.appointments.filter((a) => a.status === 'done').length,
    no_show: workspace.appointments.filter((a) => a.status === 'no_show').length,
  };
  const funnelMax = Math.max(1, workspace.appointments.length);
  const activeFunnelScopeLabel = workspace.activeSession
    ? `${workspace.activeChamber?.name[locale] ?? workspace.activeSession.chamberId} · ${formatTime12h(workspace.activeSession.startTime, locale)} – ${formatTime12h(workspace.activeSession.endTime, locale)}`
    : locale === 'bn'
      ? 'সক্রিয় সেশন নেই'
      : 'No active session';

  // Flagged report-visit appointments for today
  const flaggedReportAppointments = workspace.appointments.filter(
    (a) =>
      a.visitType === 'report' &&
      a.status !== 'cancelled' &&
      a.status !== 'no_show',
  );

  return (
    <div className="space-y-6">
      {/* Calm Ink Teal & White Header */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-white">
            <Stethoscope className="h-5 w-5" aria-hidden={true} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {locale === 'bn' ? 'ডাক্তার ড্যাশবোর্ড' : 'Doctor Dashboard'}
            </h1>
            <p className="truncate text-xs text-muted-foreground sm:text-sm">
              {overview.doctor.name[locale]} ·{' '}
              {formatDateLabel(overview.today, locale)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
              sseConnected
                ? 'border-[#2E7D4F]/30 bg-[#E8F5EE] text-[var(--success)]'
                : 'border-border bg-muted text-muted-foreground'
            }`}
          >
            <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>
              {sseConnected
                ? locale === 'bn'
                  ? 'লাইভ'
                  : 'Live'
                : locale === 'bn'
                  ? 'সিঙ্কিং'
                  : 'Syncing'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => void refreshDashboard()}
            disabled={isRefreshing}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden={true}
            />
            <span>{locale === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>

          <Link
            href="/panel/today"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Activity className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'লাইভ কিউ' : 'Live Queue'}</span>
          </Link>
        </div>
      </section>

      {/* Calm Ink Teal & White KPI Cards (tabular-nums) */}
      <section
        aria-label={
          locale === 'bn' ? 'আজকের প্রধান পরিসংখ্যান' : 'Key clinical metrics'
        }
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <article className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              {locale === 'bn' ? 'আজকের সিরিয়াল' : "Today's Bookings"}
            </span>
            <Calendar
              className="h-4 w-4 shrink-0 text-foreground"
              aria-hidden={true}
            />
          </div>
          <p
            data-testid="kpi-today-appointments"
            className="mt-2 text-3xl font-bold tabular-nums text-foreground"
          >
            {formatDigits(overview.totals.todayAppointmentsCount, locale)}
          </p>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            {locale === 'bn'
              ? `মোট নিবন্ধিত রোগী: ${formatDigits(overview.totals.totalPatients, 'bn')}`
              : `Total patients: ${overview.totals.totalPatients}`}
          </p>
        </article>

        <article className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              {locale === 'bn' ? 'সম্পন্ন পরামর্শ' : 'Consultations Done'}
            </span>
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-[var(--success)]"
              aria-hidden={true}
            />
          </div>
          <p
            data-testid="kpi-today-done"
            className="mt-2 text-3xl font-bold tabular-nums text-foreground"
          >
            {formatDigits(overview.totals.todayDoneCount, locale)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {locale === 'bn' ? 'আজকের সেশন থেকে' : 'Completed today'}
          </p>
        </article>

        <article className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              {locale === 'bn' ? 'অপেক্ষমাণ রোগী' : 'Waiting Queue'}
            </span>
            <Clock
              className="h-4 w-4 shrink-0 text-primary"
              aria-hidden={true}
            />
          </div>
          <p
            data-testid="kpi-today-waiting"
            className="mt-2 text-3xl font-bold tabular-nums text-foreground"
          >
            {formatDigits(overview.totals.todayWaitingCount, locale)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {locale === 'bn'
              ? 'বুকড, উপস্থিত ও চেম্বারে'
              : 'Booked, arrived & in room'}
          </p>
        </article>

        <article className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              {locale === 'bn' ? 'আজকের সংগ্রহ' : "Today's Revenue"}
            </span>
            <Users
              className="h-4 w-4 shrink-0 text-foreground"
              aria-hidden={true}
            />
          </div>
          <p
            data-testid="kpi-today-revenue"
            className="mt-2 text-3xl font-bold tabular-nums text-foreground"
          >
            {formatBdt(overview.totals.todayRevenue, locale)}
          </p>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            {locale === 'bn'
              ? `সর্বমোট: ${formatBdt(overview.totals.totalRevenue, 'bn')}`
              : `All-time: ${formatBdt(overview.totals.totalRevenue, 'en')}`}
          </p>
        </article>
      </section>

      {/* Live Patient Funnel & Flagged Report Visits */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Patient Funnel */}
        <section
          data-testid="doctor-patient-funnel"
          className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'সক্রিয় সেশনের রোগী ফানেল'
                  : 'Active Session Patient Funnel'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {activeFunnelScopeLabel}
              </p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-muted-foreground">
              {locale === 'bn'
                ? `মোট ${formatDigits(workspace.appointments.length, 'bn')} জন`
                : `${workspace.appointments.length} appointment(s)`}
            </span>
          </div>

          <div className="space-y-3">
            {/* Booked */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <StatusBadge status="booked" locale={locale} />
                <span
                  data-testid="funnel-count-booked"
                  className="text-sm font-bold tabular-nums text-foreground"
                >
                  {formatDigits(funnelCounts.booked, locale)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{
                    width: `${Math.round((funnelCounts.booked / funnelMax) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Arrived */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <StatusBadge status="arrived" locale={locale} />
                <span
                  data-testid="funnel-count-arrived"
                  className="text-sm font-bold tabular-nums text-foreground"
                >
                  {formatDigits(funnelCounts.arrived, locale)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-foreground transition-all"
                  style={{
                    width: `${Math.round((funnelCounts.arrived / funnelMax) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Waiting Total */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-semibold text-foreground">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>
                    {locale === 'bn' ? 'মোট অপেক্ষমাণ' : 'Active Waiting'}
                  </span>
                </span>
                <span
                  data-testid="funnel-count-waiting"
                  className="text-sm font-bold tabular-nums text-foreground"
                >
                  {formatDigits(funnelCounts.waiting, locale)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary/80 transition-all"
                  style={{
                    width: `${Math.round((funnelCounts.waiting / funnelMax) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Done */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <StatusBadge status="done" locale={locale} />
                <span
                  data-testid="funnel-count-done"
                  className="text-sm font-bold tabular-nums text-foreground"
                >
                  {formatDigits(funnelCounts.done, locale)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-[var(--success)] transition-all"
                  style={{
                    width: `${Math.round((funnelCounts.done / funnelMax) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* No Show */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <StatusBadge status="no_show" locale={locale} />
                <span
                  data-testid="funnel-count-no-show"
                  className="text-sm font-bold tabular-nums text-foreground"
                >
                  {formatDigits(funnelCounts.no_show, locale)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-[var(--danger)] transition-all"
                  style={{
                    width: `${Math.round((funnelCounts.no_show / funnelMax) * 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Today's Sessions Summary */}
          {overview.todaySessions.length > 0 ? (
            <div className="space-y-2 border-t border-border pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {locale === 'bn' ? 'আজকের চলমান সেশন' : "Today's Sessions"}
              </h3>
              <ul className="space-y-2">
                {overview.todaySessions.map((session) => (
                  <li
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {session.chamberName?.[locale] ?? session.chamberId}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatTime12h(session.startTime, locale)} –{' '}
                        {formatTime12h(session.endTime, locale)} ·{' '}
                        <span className="tabular-nums">
                          {locale === 'bn'
                            ? `বুকড ${formatDigits(session.booked, 'bn')}/${formatDigits(session.capacity, 'bn')}`
                            : `Booked ${session.booked}/${session.capacity}`}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold tabular-nums text-foreground">
                        {locale === 'bn'
                          ? `সিরিয়াল #${formatDigits(session.currentSerial, 'bn')}`
                          : `Now #${session.currentSerial}`}
                      </span>
                      <SessionStatusBadge
                        status={session.status}
                        locale={locale}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        {/* Flagged Report Visits */}
        <section
          data-testid="flagged-report-visits"
          className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6 lg:col-span-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText
                className="h-5 w-5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'রিপোর্ট ভিজিট সতর্কতা'
                  : 'Flagged Report Visits'}
              </h2>
            </div>
            <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
              {formatDigits(flaggedReportAppointments.length, locale)}
            </span>
          </div>

          {flaggedReportAppointments.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-background p-5 text-center text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'আজকের সেশনে কোনো রিপোর্ট রিভিউ ভিজিট নেই।'
                : 'No report-review visits flagged for the active session.'}
            </p>
          ) : (
            <ul className="space-y-3">
              {flaggedReportAppointments.map((apt) => (
                <li
                  key={apt.id}
                  className="space-y-2 rounded-xl border border-border bg-background p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        <span className="mr-1.5 font-mono tabular-nums text-primary">
                          #{formatDigits(apt.serial, locale)}
                        </span>
                        {apt.patientSnapshot.name}
                      </p>
                      {apt.chiefComplaint ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {apt.chiefComplaint}
                        </p>
                      ) : null}
                    </div>
                    <StatusBadge status={apt.status} locale={locale} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#D99B26] bg-[var(--warning)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--foreground)]">
                      <AlertCircle
                        className="h-3 w-3 shrink-0"
                        aria-hidden={true}
                      />
                      <span>
                        {locale === 'bn' ? 'রিপোর্ট রিভিউ' : 'Report Review'}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => handleSelectAppointment(apt.id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <Save className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                      <span>
                        {locale === 'bn' ? 'নোট লিখুন' : 'Add Note'}
                      </span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Uploaded Private Lab Reports (Signed Access) */}
      <section
        data-testid="doctor-recent-reports"
        className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText
              className="h-5 w-5 shrink-0 text-primary"
              aria-hidden={true}
            />
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'রোগীদের আপলোডকৃত ল্যাব রিপোর্ট'
                  : 'Uploaded Patient Lab Reports'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {locale === 'bn'
                  ? 'প্রতিটি রিপোর্ট দেখার জন্য স্বল্পমেয়াদী স্বাক্ষরিত লিংক ব্যবহৃত হয় এবং অডিট লগে সংরক্ষিত হয়।'
                  : 'Protected by 5-minute signed links; every view is recorded in the audit log.'}
              </p>
            </div>
          </div>
          <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
            {formatDigits(overview.recentReports.length, locale)}
          </span>
        </div>

        {reportViewError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden={true}
            />
            <span>{reportViewError}</span>
          </div>
        ) : null}

        {overview.recentReports.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-background p-5 text-center text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'এখনো কোনো রোগীর ল্যাব রিপোর্ট আপলোড হয়নি।'
              : 'No patient lab reports uploaded yet.'}
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {overview.recentReports.map((report) => (
              <li
                key={report.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background p-4 text-sm"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate font-bold text-foreground">
                      {report.fileName}
                    </span>
                    <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                      {formatReportSize(report.size, locale)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {report.patientName ?? report.patientId}
                    {report.patientNo ? ` (${report.patientNo})` : ''} ·{' '}
                    {formatDateLabel(report.createdAt.slice(0, 10), locale)}
                  </p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {locale === 'bn' ? 'স্বয়ংক্রিয় মুছে ফেলা:' : 'Retained until:'}{' '}
                    {formatDateLabel(report.deleteAfter.slice(0, 10), locale)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={openingReportId === report.id}
                    onClick={() => void handleOpenReport(report.id, false)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                  >
                    {openingReportId === report.id ? (
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden={true}
                      />
                    ) : (
                      <ExternalLink
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden={true}
                      />
                    )}
                    <span>
                      {locale === 'bn' ? 'নিরাপদে দেখুন' : 'View Signed'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={openingReportId === report.id}
                    onClick={() => void handleOpenReport(report.id, true)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                  >
                    <Download
                      className="h-3.5 w-3.5 shrink-0 text-primary"
                      aria-hidden={true}
                    />
                    <span>{locale === 'bn' ? 'ডাউনলোড' : 'Download'}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Multi-Chamber Revenue & Capacity Comparison */}
      <section
        data-testid="doctor-chamber-comparison"
        className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2
              className="h-5 w-5 shrink-0 text-foreground"
              aria-hidden={true}
            />
            <h2 className="text-lg font-bold text-foreground">
              {locale === 'bn'
                ? 'চেম্বার-ভিত্তিক তুলনা'
                : 'Multi-Chamber Comparison'}
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            {locale === 'bn'
              ? 'আজকের ধারণক্ষমতা ও আয়'
              : "Today's capacity & revenue"}
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {overview.chambers.map((chamber) => {
            const pct =
              chamber.todayCapacity > 0
                ? Math.min(
                    100,
                    Math.round(
                      (chamber.todayBooked / chamber.todayCapacity) * 100,
                    ),
                  )
                : 0;
            return (
              <article
                key={chamber.chamberId}
                className="flex flex-col justify-between space-y-3 rounded-xl border border-border bg-background p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-foreground">
                      {chamber.name[locale]}
                    </h3>
                    <BookingModeBadge
                      mode={chamber.bookingMode}
                      locale={locale}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {chamber.area[locale]}
                  </p>
                </div>

                <div className="space-y-2 border-t border-border pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      {locale === 'bn' ? 'আজকের বুকিং' : "Today's Load"}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {chamber.todayCapacity > 0
                        ? `${formatDigits(chamber.todayBooked, locale)} / ${formatDigits(chamber.todayCapacity, locale)}`
                        : locale === 'bn'
                          ? 'তথ্য মাত্র'
                          : 'Info only'}
                    </span>
                  </div>
                  {chamber.todayCapacity > 0 ? (
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-foreground"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      {locale === 'bn' ? 'আজকের আয়' : "Today's Revenue"}
                    </span>
                    <span className="text-sm font-bold tabular-nums text-foreground">
                      {formatBdt(chamber.todayRevenue, locale)}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Private Visit Notes Editor & Recent Notes */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6 lg:col-span-6">
          <div className="flex items-center gap-2">
            <Lock
              className="h-5 w-5 shrink-0 text-foreground"
              aria-hidden={true}
            />
            <h2 className="text-lg font-bold text-foreground">
              {locale === 'bn'
                ? 'ব্যক্তিগত ভিজিট নোট (ডাক্তার)'
                : 'Private Clinical Visit Note'}
            </h2>
          </div>

          <form onSubmit={(e) => void handleSaveNote(e)} className="space-y-4">
            <div>
              <label
                htmlFor="visit-appointment-select"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'রোগীর সিরিয়াল' : 'Patient Serial'}
              </label>
              <select
                id="visit-appointment-select"
                value={selectedAppointmentId}
                onChange={(e) => handleSelectAppointment(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {selectableAppointments.length === 0 ? (
                  <option value="">
                    {locale === 'bn'
                      ? 'আজকের সেশনে কোনো সিরিয়াল নেই'
                      : 'No appointments in active session'}
                  </option>
                ) : (
                  selectableAppointments.map((apt) => (
                    <option key={apt.id} value={apt.id}>
                      #{apt.serial} — {apt.patientSnapshot.name} (
                      {getVisitTypeLabel(apt.visitType, locale)})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="visit-type-select"
                  className="mb-1.5 block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'ভিজিটের ধরন' : 'Visit Type'}
                </label>
                <select
                  id="visit-type-select"
                  value={visitType}
                  onChange={(e) => setVisitType(e.target.value as VisitType)}
                  className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <option value="new">
                    {getVisitTypeLabel('new', locale)}
                  </option>
                  <option value="follow_up">
                    {getVisitTypeLabel('follow_up', locale)}
                  </option>
                  <option value="report">
                    {getVisitTypeLabel('report', locale)}
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="visit-followup-date"
                  className="mb-1.5 block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn'
                    ? 'ফলো-আপ তারিখ (ঐচ্ছিক)'
                    : 'Follow-up Date (Optional)'}
                </label>
                <input
                  id="visit-followup-date"
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="visit-doctor-note"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                {locale === 'bn'
                  ? 'ব্যক্তিগত ক্লিনিক্যাল নোট'
                  : 'Private Clinical Note'}
              </label>
              <textarea
                id="visit-doctor-note"
                rows={4}
                maxLength={2000}
                value={doctorNote}
                onChange={(e) => setDoctorNote(e.target.value)}
                placeholder={
                  locale === 'bn'
                    ? 'শুধুমাত্র চিকিৎসকের জন্য ক্লিনিক্যাল পর্যবেক্ষণ লিখুন...'
                    : 'Enter confidential clinical observations visible only to permitted staff...'
                }
                className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            {noteError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden={true}
                />
                <span>{noteError}</span>
              </div>
            ) : null}

            {noteSuccess ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-lg border border-[#2E7D4F]/30 bg-[#E8F5EE] px-3.5 py-2.5 text-xs font-medium text-[var(--success)]"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden={true}
                />
                <span>{noteSuccess}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isSavingNote || selectableAppointments.length === 0}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {isSavingNote ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
              ) : (
                <Save className="h-4 w-4 shrink-0" aria-hidden={true} />
              )}
              <span>
                {locale === 'bn'
                  ? 'ব্যক্তিগত নোট সংরক্ষণ করুন'
                  : 'Save Private Note'}
              </span>
            </button>
          </form>
        </section>

        {/* Recent Private Visits & Audit Activity */}
        <section className="space-y-6 lg:col-span-6">
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
            <h2 className="text-lg font-bold text-foreground">
              {locale === 'bn'
                ? 'সাম্প্রতিক ক্লিনিক্যাল নোট'
                : 'Recent Private Visit Notes'}
            </h2>

            {overview.recentVisits.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {locale === 'bn'
                  ? 'এখনো কোনো ভিজিট নোট সংরক্ষিত হয়নি।'
                  : 'No private visit notes recorded yet.'}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {overview.recentVisits.slice(0, 5).map((visit) => (
                  <li
                    key={visit.id}
                    className="rounded-xl border border-border bg-background p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-foreground">
                        {visit.patientName ?? visit.patientId}
                        {visit.patientNo ? (
                          <span className="ml-1.5 font-mono text-xs font-normal text-muted-foreground">
                            ({visit.patientNo})
                          </span>
                        ) : null}
                      </span>
                      <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">
                        {getVisitTypeLabel(visit.visitType, locale)}
                      </span>
                    </div>
                    {visit.doctorNote ? (
                      <p className="mt-1.5 text-xs text-foreground">
                        {visit.doctorNote}
                      </p>
                    ) : null}
                    {visit.followUpDate ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {locale === 'bn' ? 'ফলো-আপ:' : 'Follow-up:'}{' '}
                        {formatDateLabel(visit.followUpDate, locale)}
                      </p>
                    ) : null}
                    {visit.prescriptionPath ? (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border/70 pt-2">
                        <a
                          href={`/api/v1/panel/prescriptions/${encodeURIComponent(visit.id)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <ImageIcon
                            className="h-3.5 w-3.5 shrink-0 text-primary"
                            aria-hidden={true}
                          />
                          <span>
                            {locale === 'bn'
                              ? 'প্রেসক্রিপশন দেখুন'
                              : 'View Prescription'}
                          </span>
                        </a>
                        <a
                          href={`/api/v1/panel/prescriptions/${encodeURIComponent(visit.id)}?download=1`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Download
                            className="h-3.5 w-3.5 shrink-0 text-primary"
                            aria-hidden={true}
                          />
                          <span>
                            {locale === 'bn' ? 'ডাউনলোড' : 'Download Rx'}
                          </span>
                        </a>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
            <div className="flex items-center gap-2">
              <History
                className="h-4 w-4 shrink-0 text-foreground"
                aria-hidden={true}
              />
              <h2 className="text-base font-bold text-foreground">
                {locale === 'bn'
                  ? 'সাম্প্রতিক কার্যক্রম লগ'
                  : 'Recent Audit Activity'}
              </h2>
            </div>

            {overview.recentAuditLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {locale === 'bn'
                  ? 'কোনো সাম্প্রতিক লগ নেই।'
                  : 'No recent audit events.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {overview.recentAuditLogs.slice(0, 6).map((log) => (
                  <li
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-foreground">
                      {getAuditActionLabel(log.action, locale)}
                    </span>
                    <span className="font-mono text-muted-foreground">
                      {log.actorRole} · {log.at.slice(11, 16)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

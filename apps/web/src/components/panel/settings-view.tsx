'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  Loader2,
  Lock,
  Mail,
  Palette,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
} from 'lucide-react';
import type {
  BookingMode,
  Chamber,
  Doctor,
  Locale,
  Notification,
} from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge } from '@/components/site/booking-mode-badge';
import type { Actor } from '@/server/adapters/types';
import { DoctorAccessNotice } from './doctor-access-notice';

export interface SettingsWorkspaceData {
  doctor: Doctor;
  chambers: Chamber[];
}

export interface SettingsViewProps {
  actor: Actor;
  initialData: SettingsWorkspaceData;
  initialEmailState?: {
    mode: 'mock' | 'resend';
    notifications: Notification[];
  };
}

interface ChamberDraft {
  id: string;
  name: Chamber['name'];
  area: Chamber['area'];
  bookingMode: BookingMode;
  newFee: string;
  followUpFee: string;
  reportFee: string;
  followUpDays: string;
  reportFreeDays: string;
  avgConsultMinutes: string;
  active: boolean;
}

function buildChamberDrafts(chambers: Chamber[]): ChamberDraft[] {
  return chambers.map((ch) => ({
    id: ch.id,
    name: ch.name,
    area: ch.area,
    bookingMode: ch.bookingMode,
    newFee: String(ch.fees.new),
    followUpFee: String(ch.fees.followUp),
    reportFee: String(ch.fees.report),
    followUpDays: String(ch.followUpDays),
    reportFreeDays: String(ch.reportFreeDays),
    avgConsultMinutes: String(ch.avgConsultMinutes),
    active: ch.active,
  }));
}

function parseNonNegativeNumber(raw: string): number | null {
  if (raw.trim() === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

function parsePositiveInt(raw: string): number | null {
  if (raw.trim() === '') return null;
  const num = Number.parseInt(raw, 10);
  if (!Number.isFinite(num) || num < 1) return null;
  return num;
}

function parseNonNegativeInt(raw: string): number | null {
  if (raw.trim() === '') return null;
  const num = Number.parseInt(raw, 10);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

/**
 * Doctor-only Chamber & Assistant Permission Settings (/panel/settings).
 * Uses Ink Teal & White surfaces with zero Coral buttons, per-chamber fee/pace controls,
 * granular assistant permissions, and BM&DC medical ethics compliance notice for testimonials.
 */
export function SettingsView({
  actor,
  initialData,
  initialEmailState,
}: SettingsViewProps) {
  const { locale } = useI18n();
  const isDoctor = actor.role === 'doctor' || actor.role === 'super_admin';

  const [defaultLocale, setDefaultLocale] = useState<Locale>(
    initialData.doctor.defaultLocale,
  );
  const [doctorEmail, setDoctorEmail] = useState<string>(
    initialData.doctor.email ?? '',
  );
  const [emailMode, setEmailMode] = useState<'mock' | 'resend'>(
    initialEmailState?.mode ?? 'mock',
  );
  const [emailOutbox, setEmailOutbox] = useState<Notification[]>(
    initialEmailState?.notifications ?? [],
  );
  const [emailLoading, setEmailLoading] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [testEmailMessage, setTestEmailMessage] = useState<string | null>(null);
  const [testEmailError, setTestEmailError] = useState<string | null>(null);
  const [lateSkipOffset, setLateSkipOffset] = useState<string>(
    String(initialData.doctor.lateSkipOffset),
  );
  const [showTestimonials, setShowTestimonials] = useState<boolean>(
    initialData.doctor.theme.showTestimonials,
  );

  const [canViewCash, setCanViewCash] = useState<boolean>(
    initialData.doctor.assistantPermissions.canViewCash,
  );
  const [canViewReports, setCanViewReports] = useState<boolean>(
    initialData.doctor.assistantPermissions.canViewReports,
  );
  const [canViewPrivateNotes, setCanViewPrivateNotes] = useState<boolean>(
    initialData.doctor.assistantPermissions.canViewPrivateNotes,
  );
  const [canCapturePrescription, setCanCapturePrescription] = useState<boolean>(
    initialData.doctor.assistantPermissions.canCapturePrescription,
  );

  const [chamberDrafts, setChamberDrafts] = useState<ChamberDraft[]>(() =>
    buildChamberDrafts(initialData.chambers),
  );

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  async function loadEmailOutbox() {
    if (!isDoctor) return;
    setEmailLoading(true);
    try {
      const response = await fetch('/api/v1/panel/email/outbox?limit=15', {
        cache: 'no-store',
      });
      if (!response?.ok) return;
      const data = (await response.json()) as {
        mode?: 'mock' | 'resend';
        notifications?: Notification[];
      };
      if (data.mode) setEmailMode(data.mode);
      if (Array.isArray(data.notifications)) setEmailOutbox(data.notifications);
    } catch {
      // Keep existing outbox view intact on transient refresh errors
    } finally {
      setEmailLoading(false);
    }
  }

  async function handleSendTestEmail() {
    setSendingTestEmail(true);
    setTestEmailMessage(null);
    setTestEmailError(null);
    const trimmed = doctorEmail.trim();
    if (!trimmed) {
      setTestEmailError(
        locale === 'bn'
          ? 'টেস্ট ইমেইল পাঠাতে প্রথমে একটি বৈধ ইমেইল ঠিকানা লিখুন।'
          : 'Enter a valid notification email address first.',
      );
      setSendingTestEmail(false);
      return;
    }

    try {
      const response = await fetch('/api/v1/panel/email/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: trimmed }),
      });
      const data = (await response.json()) as {
        mode?: 'mock' | 'resend';
        notification?: Notification;
        error?: { message?: string };
      };
      if (!response.ok) {
        setTestEmailError(
          data.error?.message ??
            (locale === 'bn'
              ? 'টেস্ট ইমেইল পাঠানো যায়নি।'
              : 'Unable to send test email.'),
        );
        return;
      }
      if (data.mode) setEmailMode(data.mode);
      if (data.notification?.status === 'failed') {
        setTestEmailError(
          locale === 'bn'
            ? 'ইমেইল প্রেরণ ব্যর্থ হয়েছে। Resend API কনফিগারেশন যাচাই করুন।'
            : 'Email delivery failed. Check your Resend API credentials.',
        );
      } else {
        setTestEmailMessage(
          locale === 'bn'
            ? `${trimmed} ঠিকানায় টেস্ট ইমেইল পাঠানো হয়েছে (${data.mode === 'resend' ? 'Resend Live' : 'লোকাল আউটবক্স'})।`
            : `Test email sent to ${trimmed} (${data.mode === 'resend' ? 'Resend Live' : 'Simulated Outbox'}).`,
        );
      }
      await loadEmailOutbox();
    } catch {
      setTestEmailError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটির কারণে টেস্ট ইমেইল পাঠানো যায়নি।'
          : 'Network error while sending test email.',
      );
    } finally {
      setSendingTestEmail(false);
    }
  }

  if (!isDoctor) {
    return <DoctorAccessNotice />;
  }

  function updateChamberField<K extends keyof ChamberDraft>(
    chamberId: string,
    field: K,
    value: ChamberDraft[K],
  ) {
    setChamberDrafts((prev) =>
      prev.map((ch) => (ch.id === chamberId ? { ...ch, [field]: value } : ch)),
    );
  }

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setSavedMessage(null);

    const parsedLateSkip = parsePositiveInt(lateSkipOffset);
    if (parsedLateSkip === null) {
      setErrorMessage(
        locale === 'bn'
          ? 'লেট-স্কিপ অফসেট অবশ্যই ১ বা তার বেশি পূর্ণসংখ্যা হতে হবে।'
          : 'Late-skip re-insertion offset must be a whole number of at least 1.',
      );
      setSaving(false);
      return;
    }

    const chambersPayload: Array<{
      id: string;
      bookingMode: BookingMode;
      fees: { new: number; followUp: number; report: number };
      followUpDays: number;
      reportFreeDays: number;
      avgConsultMinutes: number;
      lateSkipOffset: number;
      active: boolean;
    }> = [];

    for (const ch of chamberDrafts) {
      const newFee = parseNonNegativeNumber(ch.newFee);
      const followUpFee = parseNonNegativeNumber(ch.followUpFee);
      const reportFee = parseNonNegativeNumber(ch.reportFee);
      const followUpDays = parseNonNegativeInt(ch.followUpDays);
      const reportFreeDays = parseNonNegativeInt(ch.reportFreeDays);
      const avgConsultMinutes = parsePositiveInt(ch.avgConsultMinutes);

      if (
        newFee === null ||
        followUpFee === null ||
        reportFee === null ||
        followUpDays === null ||
        reportFreeDays === null ||
        avgConsultMinutes === null
      ) {
        setErrorMessage(
          locale === 'bn'
            ? `${ch.name.bn} চেম্বারের ফি ও সময়সীমার মান সঠিক নয়। অনুগ্রহ করে সংখ্যাগুলো যাচাই করুন।`
            : `Please check fee and duration numbers for ${ch.name.en}.`,
        );
        setSaving(false);
        return;
      }

      chambersPayload.push({
        id: ch.id,
        bookingMode: ch.bookingMode,
        fees: {
          new: newFee,
          followUp: followUpFee,
          report: reportFee,
        },
        followUpDays,
        reportFreeDays,
        avgConsultMinutes,
        lateSkipOffset: parsedLateSkip,
        active: ch.active,
      });
    }

    const trimmedDoctorEmail = doctorEmail.trim();
    if (
      trimmedDoctorEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedDoctorEmail)
    ) {
      setErrorMessage(
        locale === 'bn'
          ? 'সঠিক নোটিফিকেশন ইমেইল ঠিকানা লিখুন।'
          : 'Enter a valid notification email address.',
      );
      setSaving(false);
      return;
    }

    const payload = {
      ...(trimmedDoctorEmail ? { email: trimmedDoctorEmail } : {}),
      defaultLocale,
      lateSkipOffset: parsedLateSkip,
      theme: {
        showTestimonials,
      },
      assistantPermissions: {
        canViewCash,
        canViewReports,
        canViewPrivateNotes,
        canCapturePrescription,
      },
      chambers: chambersPayload,
    };

    try {
      const response = await fetch('/api/v1/panel/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        doctor?: Doctor;
        chambers?: Chamber[];
        error?: { message?: string };
      };

      if (!response.ok) {
        setErrorMessage(
          data.error?.message ??
            (locale === 'bn'
              ? 'সেটিংস সংরক্ষণ করা যায়নি।'
              : 'Unable to save chamber settings.'),
        );
        return;
      }

      if (data.doctor) {
        setDefaultLocale(data.doctor.defaultLocale);
        setDoctorEmail(data.doctor.email ?? '');
        setLateSkipOffset(String(data.doctor.lateSkipOffset));
        setShowTestimonials(data.doctor.theme.showTestimonials);
        setCanViewCash(data.doctor.assistantPermissions.canViewCash);
        setCanViewReports(data.doctor.assistantPermissions.canViewReports);
        setCanViewPrivateNotes(
          data.doctor.assistantPermissions.canViewPrivateNotes,
        );
        setCanCapturePrescription(
          data.doctor.assistantPermissions.canCapturePrescription,
        );
      }

      if (data.chambers) {
        setChamberDrafts(buildChamberDrafts(data.chambers));
      }

      setSavedMessage(
        locale === 'bn'
          ? 'চেম্বার ও সহকারী অনুমতি সেটিংস সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Chamber fees, queue rules, and assistant permissions saved.',
      );
    } catch {
      setErrorMessage(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটির কারণে সেটিংস সংরক্ষণ করা যায়নি।'
          : 'Network error while saving settings.',
      );
    } finally {
      setSaving(false);
    }
  }

  const permissionRows: ReadonlyArray<{
    id: string;
    checked: boolean;
    onChange: (next: boolean) => void;
    labelEn: string;
    labelBn: string;
    hintEn: string;
    hintBn: string;
  }> = [
    {
      id: 'perm-can-view-cash',
      checked: canViewCash,
      onChange: setCanViewCash,
      labelEn: 'Cash Ledger & Settlement',
      labelBn: 'ক্যাশ লেজার ও দিনশেষ হিসাব',
      hintEn:
        'Allows assistants to view /panel/cash daily summaries and record fee collections for their assigned chambers.',
      hintBn:
        'সহকারীরা নির্ধারিত চেম্বারের দৈনিক ক্যাশ সারাংশ দেখতে ও ফি সংগ্রহ নথিভুক্ত করতে পারবেন।',
    },
    {
      id: 'perm-can-view-reports',
      checked: canViewReports,
      onChange: setCanViewReports,
      labelEn: 'View Patient Lab Reports',
      labelBn: 'রোগীর ল্যাব রিপোর্ট দেখা',
      hintEn:
        'Allows assistants to open patient-uploaded diagnostic reports. Keep OFF if lab reports are doctor-only.',
      hintBn:
        'সহকারীরা রোগীর আপলোড করা ডায়াগনস্টিক রিপোর্ট দেখতে পারবেন। শুধুমাত্র চিকিৎসকের জন্য সীমিত রাখতে বন্ধ রাখুন।',
    },
    {
      id: 'perm-can-view-notes',
      checked: canViewPrivateNotes,
      onChange: setCanViewPrivateNotes,
      labelEn: 'View Doctor Private Notes',
      labelBn: 'চিকিৎসকের ব্যক্তিগত ক্লিনিক্যাল নোট',
      hintEn:
        'Sensitive clinical notes are restricted to the doctor by default. Enable only when explicitly delegated.',
      hintBn:
        'ব্যক্তিগত ক্লিনিক্যাল নোট ডিফল্টভাবে শুধুমাত্র চিকিৎসকের জন্য সংরক্ষিত। প্রয়োজন হলে তবেই চালু করুন।',
    },
    {
      id: 'perm-can-capture-rx',
      checked: canCapturePrescription,
      onChange: setCanCapturePrescription,
      labelEn: 'Capture Prescription Photos',
      labelBn: 'প্রেসক্রিপশন ছবি সংযুক্ত করা',
      hintEn:
        'Allows assistants at the desk to photograph paper prescriptions onto a completed visit record.',
      hintBn:
        'চেম্বার ডেস্কে থাকা সহকারী সম্পন্ন ভিজিটের সাথে কাগজের প্রেসক্রিপশনের ছবি যুক্ত করতে পারবেন।',
    },
  ];

  return (
    <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {locale === 'bn'
                ? 'চেম্বার ও অনুমতি সেটিংস'
                : 'Chamber & Assistant Settings'}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'প্রতিটি চেম্বারের পরামর্শ ফি, ফলো-আপ ও রিপোর্ট নীতি, লেট-স্কিপ নিয়ম এবং সহকারীর অনুমতি নিয়ন্ত্রণ করুন।'
                : 'Configure per-chamber consultation fees, follow-up & report windows, late-skip queue offset, and assistant access permissions.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/panel/content"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-muted px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Palette className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'কনটেন্ট ও থিম' : 'Content & Theme'}
              </span>
            </Link>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
              ) : (
                <Save className="h-4 w-4 shrink-0" aria-hidden={true} />
              )}
              <span>
                {saving
                  ? locale === 'bn'
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : locale === 'bn'
                    ? 'সেটিংস সংরক্ষণ করুন'
                    : 'Save Settings'}
              </span>
            </button>
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/5 px-3.5 py-3 text-sm text-danger"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden={true}
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {savedMessage ? (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-3 text-sm text-foreground"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-success"
              aria-hidden={true}
            />
            <span>{savedMessage}</span>
          </div>
        ) : null}
      </section>

      {/* Section 1: General Language & Late-Skip Queue Rules */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
            <SlidersHorizontal className="h-5 w-5" aria-hidden={true} />
          </span>
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {locale === 'bn'
                ? 'সাধারণ ভাষা ও কিউ নিয়ম'
                : 'General Language & Queue Defaults'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'পাবলিক সাইটের প্রাথমিক ভাষা এবং দেরিতে আসা রোগী পুনরায় যুক্ত করার ধাপ নির্ধারণ করুন।'
                : 'Default patient-site language and how many patients ahead a skipped latecomer waits upon arrival.'}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-default-locale"
              className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
            >
              <Globe className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'ডিফল্ট পাবলিক ভাষা'
                  : 'Default Public Site Language'}
              </span>
            </label>
            <select
              id="settings-default-locale"
              value={defaultLocale}
              onChange={(e) => setDefaultLocale(e.target.value as Locale)}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <option value="en">English (EN)</option>
              <option value="bn">বাংলা (BN)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-late-skip-offset"
              className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
            >
              <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'লেট-স্কিপ পুনঃপ্রবেশ ধাপ (রোগীর সংখ্যা)'
                  : 'Late-Skip Re-insertion Offset (Patients)'}
              </span>
            </label>
            <input
              id="settings-late-skip-offset"
              type="number"
              min={1}
              step={1}
              required
              value={lateSkipOffset}
              onChange={(e) => setLateSkipOffset(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'স্কিপ হওয়া রোগী পৌঁছালে বর্তমান রোগীর পর এতজন রোগীর পরে তাকে ডাকা হবে।'
                : 'When a skipped patient arrives late, they re-enter the queue after this many patients.'}
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Per-Chamber Fee Rules & Consultation Pace */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
            <Banknote className="h-5 w-5" aria-hidden={true} />
          </span>
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {locale === 'bn'
                ? 'চেম্বারভিত্তিক ফি ও পরামর্শ সময়সীমা'
                : 'Per-Chamber Fees & Consultation Pace'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'প্রতিটি চেম্বারের নতুন রোগী, ফলো-আপ, রিপোর্ট ফি এবং ফলো-আপ মেয়াদ আলাদাভাবে নির্ধারণ করুন।'
                : 'Smart fee suggestions at the assistant desk automatically apply each chamber’s fees and follow-up windows.'}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {chamberDrafts.map((chamber) => (
            <div
              key={chamber.id}
              data-testid={`chamber-settings-${chamber.id}`}
              className="rounded-xl border border-border bg-muted/35 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-primary">
                    <Building2 className="h-4 w-4" aria-hidden={true} />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-foreground">
                      {chamber.name[locale]}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {chamber.area[locale]}
                    </p>
                  </div>
                </div>

                <BookingModeBadge mode={chamber.bookingMode} locale={locale} />
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor={`ch-${chamber.id}-mode`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'বুকিং মোড' : 'Booking Mode'}
                  </label>
                  <select
                    id={`ch-${chamber.id}-mode`}
                    value={chamber.bookingMode}
                    onChange={(e) =>
                      updateChamberField(
                        chamber.id,
                        'bookingMode',
                        e.target.value as BookingMode,
                      )
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <option value="full">
                      {locale === 'bn' ? 'পূর্ণ বুকিং' : 'Full Booking'}
                    </option>
                    <option value="quota">
                      {locale === 'bn' ? 'অনলাইন কোটা' : 'Online Quota'}
                    </option>
                    <option value="info_only">
                      {locale === 'bn' ? 'শুধু তথ্য' : 'Info Only'}
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`ch-${chamber.id}-fee-new`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn'
                      ? 'নতুন ভিজিট ফি (৳)'
                      : 'New Visit Fee (BDT)'}
                  </label>
                  <input
                    id={`ch-${chamber.id}-fee-new`}
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={chamber.newFee}
                    onChange={(e) =>
                      updateChamberField(chamber.id, 'newFee', e.target.value)
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`ch-${chamber.id}-fee-followup`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'ফলো-আপ ফি (৳)' : 'Follow-up Fee (BDT)'}
                  </label>
                  <input
                    id={`ch-${chamber.id}-fee-followup`}
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={chamber.followUpFee}
                    onChange={(e) =>
                      updateChamberField(
                        chamber.id,
                        'followUpFee',
                        e.target.value,
                      )
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`ch-${chamber.id}-fee-report`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn'
                      ? 'রিপোর্ট দেখানো ফি (৳)'
                      : 'Report Review Fee (BDT)'}
                  </label>
                  <input
                    id={`ch-${chamber.id}-fee-report`}
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={chamber.reportFee}
                    onChange={(e) =>
                      updateChamberField(
                        chamber.id,
                        'reportFee',
                        e.target.value,
                      )
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`ch-${chamber.id}-followup-days`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn'
                      ? 'ফলো-আপ মেয়াদ (দিন)'
                      : 'Follow-up Window (Days)'}
                  </label>
                  <input
                    id={`ch-${chamber.id}-followup-days`}
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={chamber.followUpDays}
                    onChange={(e) =>
                      updateChamberField(
                        chamber.id,
                        'followUpDays',
                        e.target.value,
                      )
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`ch-${chamber.id}-report-days`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn'
                      ? 'ফ্রি রিপোর্ট মেয়াদ (দিন)'
                      : 'Free Report Window (Days)'}
                  </label>
                  <input
                    id={`ch-${chamber.id}-report-days`}
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={chamber.reportFreeDays}
                    onChange={(e) =>
                      updateChamberField(
                        chamber.id,
                        'reportFreeDays',
                        e.target.value,
                      )
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`ch-${chamber.id}-avg-consult`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn'
                      ? 'গড় পরামর্শ সময় (মিনিট)'
                      : 'Avg. Consult (Minutes)'}
                  </label>
                  <input
                    id={`ch-${chamber.id}-avg-consult`}
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={chamber.avgConsultMinutes}
                    onChange={(e) =>
                      updateChamberField(
                        chamber.id,
                        'avgConsultMinutes',
                        e.target.value,
                      )
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Assistant Permissions */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
            <UserCog className="h-5 w-5" aria-hidden={true} />
          </span>
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {locale === 'bn'
                ? 'চেম্বার সহকারীর অনুমতি'
                : 'Assistant Permissions'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'আপনার চেম্বার সহকারীরা কোন তথ্য দেখতে বা সংরক্ষণ করতে পারবেন তা নির্ধারণ করুন।'
                : 'Control what sensitive operational and clinical tools chamber assistants can access.'}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {permissionRows.map((perm) => (
            <label
              key={perm.id}
              htmlFor={perm.id}
              className="flex min-h-[76px] cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-muted/50"
            >
              <input
                id={perm.id}
                type="checkbox"
                checked={perm.checked}
                onChange={(e) => perm.onChange(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0 accent-primary"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">
                    {locale === 'bn' ? perm.labelBn : perm.labelEn}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      perm.checked
                        ? 'bg-success/15 text-foreground'
                        : 'bg-muted text-foreground'
                    }`}
                  >
                    {perm.checked ? (
                      <ShieldCheck
                        className="h-3 w-3 text-success"
                        aria-hidden={true}
                      />
                    ) : (
                      <Lock
                        className="h-3 w-3 text-muted-foreground"
                        aria-hidden={true}
                      />
                    )}
                    <span>
                      {perm.checked
                        ? locale === 'bn'
                          ? 'অনুমোদিত'
                          : 'Allowed'
                        : locale === 'bn'
                          ? 'সীমিত'
                          : 'Restricted'}
                    </span>
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {locale === 'bn' ? perm.hintBn : perm.hintEn}
                </p>
              </div>
            </label>
          ))}
        </div>
      </section>

      {/* Section 4: Email Notifications & Outbox Preview */}
      <section
        data-testid="email-settings-section"
        className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <Mail className="h-5 w-5" aria-hidden={true} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'ইমেইল নোটিফিকেশন ও আউটবক্স'
                  : 'Email Notifications & Outbox'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {locale === 'bn'
                  ? 'বুকিং রসিদ, ল্যাব রিপোর্ট অ্যালার্ট, বিলম্ব নোটিশ ও দিনশেষ সারাংশ — মেডিকেল ফাইল কখনো ইমেইলে সংযুক্ত করা হয় না।'
                  : 'Booking receipts, lab report alerts, delay notices, and daily summaries — medical files are never attached.'}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              emailMode === 'resend'
                ? 'bg-success/15 text-foreground'
                : 'bg-muted text-foreground'
            }`}
          >
            {emailMode === 'resend' ? (
              <CheckCircle2
                className="h-3.5 w-3.5 text-success"
                aria-hidden={true}
              />
            ) : (
              <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
            )}
            <span>
              {emailMode === 'resend'
                ? locale === 'bn'
                  ? 'Resend লাইভ'
                  : 'Resend Live'
                : locale === 'bn'
                  ? 'সিমুলেটেড আউটবক্স (লোকাল)'
                  : 'Simulated Outbox (Local)'}
            </span>
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <label
              htmlFor="settings-doctor-email"
              className="block text-sm font-semibold text-foreground"
            >
              {locale === 'bn'
                ? 'চিকিৎসকের নোটিফিকেশন ইমেইল'
                : 'Doctor Notification Email'}
            </label>
            <input
              id="settings-doctor-email"
              type="email"
              inputMode="email"
              value={doctorEmail}
              onChange={(e) => setDoctorEmail(e.target.value)}
              placeholder="doctor@yourchamber.com"
              className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSendTestEmail()}
              disabled={sendingTestEmail}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-primary bg-surface px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {sendingTestEmail ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
              ) : (
                <Send className="h-4 w-4 shrink-0" aria-hidden={true} />
              )}
              <span>
                {sendingTestEmail
                  ? locale === 'bn'
                    ? 'পাঠানো হচ্ছে...'
                    : 'Sending...'
                  : locale === 'bn'
                    ? 'টেস্ট ইমেইল পাঠান'
                    : 'Send Test Email'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void loadEmailOutbox()}
              disabled={emailLoading}
              aria-label={locale === 'bn' ? 'আউটবক্স রিফ্রেশ করুন' : 'Refresh email outbox'}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${emailLoading ? 'animate-spin' : ''}`}
                aria-hidden={true}
              />
            </button>
          </div>
        </div>

        {testEmailError ? (
          <p
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs font-medium text-[var(--danger)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{testEmailError}</span>
          </p>
        ) : null}

        {testEmailMessage ? (
          <p
            role="status"
            className="mt-3 flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-xs font-medium text-foreground"
          >
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-success"
              aria-hidden={true}
            />
            <span>{testEmailMessage}</span>
          </p>
        ) : null}

        <div className="mt-5 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {locale === 'bn' ? 'সাম্প্রতিক ইমেইল লগ' : 'Recent Email Outbox'}
            </h3>
            <span className="text-xs text-muted-foreground">
              {emailOutbox.length}{' '}
              {locale === 'bn' ? 'টি ইমেইল' : 'messages'}
            </span>
          </div>

          {emailOutbox.length === 0 ? (
            <p className="mt-3 rounded-xl bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'এখনো কোনো ইমেইল পাঠানো হয়নি। উপরের "টেস্ট ইমেইল পাঠান" বাটনে ক্লিক করে পরীক্ষা করুন।'
                : 'No emails recorded yet. Click "Send Test Email" above to preview delivery.'}
            </p>
          ) : (
            <div className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border">
              {emailOutbox.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-1.5 bg-background px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {item.subject ?? item.template}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.recipientEmail ?? '—'} · {item.template}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        item.status === 'sent'
                          ? 'bg-success/15 text-foreground'
                          : item.status === 'failed'
                            ? 'bg-[var(--danger)]/15 text-[var(--danger)]'
                            : 'bg-[#F2B441] text-[#0B3B40]'
                      }`}
                    >
                      {item.status === 'sent' ? (
                        <CheckCircle2
                          className="h-3 w-3 text-success"
                          aria-hidden={true}
                        />
                      ) : item.status === 'failed' ? (
                        <AlertCircle className="h-3 w-3" aria-hidden={true} />
                      ) : (
                        <Clock className="h-3 w-3" aria-hidden={true} />
                      )}
                      <span>
                        {item.status === 'sent'
                          ? locale === 'bn'
                            ? 'প্রেরিত'
                            : 'Sent'
                          : item.status === 'failed'
                            ? locale === 'bn'
                              ? 'ব্যর্থ'
                              : 'Failed'
                            : locale === 'bn'
                              ? 'কিউতে'
                              : 'Queued'}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 5: BM&DC Medical Ethics & Testimonials Compliance */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <ShieldAlert className="h-5 w-5" aria-hidden={true} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'চিকিৎসা নীতিমালা ও রোগীর মন্তব্য'
                  : 'Medical Ethics & Public Testimonials'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {locale === 'bn'
                  ? 'বাংলাদেশ মেডিকেল অ্যান্ড ডেন্টাল কাউন্সিল (BM&DC) নির্দেশিকা অনুসরণ করে ডিফল্টভাবে বন্ধ রাখা হয়েছে।'
                  : 'Aligned with Bangladesh Medical & Dental Council (BM&DC) ethical standards.'}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2B441] px-3 py-1 text-xs font-bold text-[#0B3B40]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>
              {locale === 'bn'
                ? 'BM&DC নীতিমালা সতর্কতা'
                : 'BM&DC Ethics Notice'}
            </span>
          </span>
        </div>

        <div
          data-testid="bmdc-testimonials-notice"
          className="mt-4 rounded-xl border border-[#F2B441] bg-[#F2B441]/15 p-4 text-sm text-[#0B3B40]"
        >
          <p className="font-semibold">
            {locale === 'bn'
              ? 'কেন রোগীর মন্তব্য (Testimonials) ডিফল্টভাবে বন্ধ থাকে?'
              : 'Why are Patient Testimonials OFF by default under BM&DC compliance?'}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#0B3B40]/90">
            {locale === 'bn'
              ? 'BM&DC চিকিৎসা নীতিমালা অনুযায়ী চিকিৎসকদের প্রচারণামূলক বিজ্ঞাপন, অযাচাইকৃত প্রশংসাপত্র বা আরোগ্যের গ্যারান্টি প্রদর্শন নিরুৎসাহিত করা হয়। রোগীর আস্থা তৈরিতে যাচাইকৃত ডিগ্রি, BM&DC নিবন্ধন নম্বর এবং স্বচ্ছ চেম্বার সময়সূচি ব্যবহার করুন।'
              : 'Under BM&DC professional ethics guidelines, promotional solicitation, unverified testimonials, and unproven cure claims are discouraged for registered physicians. Keep testimonials OFF unless explicitly reviewed for compliance; rely on verified BM&DC credentials and transparent chamber hours instead.'}
          </p>
        </div>

        <label
          htmlFor="settings-show-testimonials"
          className="mt-4 flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3"
        >
          <div className="flex items-center gap-3">
            <input
              id="settings-show-testimonials"
              type="checkbox"
              checked={showTestimonials}
              onChange={(e) => setShowTestimonials(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-primary"
            />
            <div>
              <span className="block text-sm font-semibold text-foreground">
                {locale === 'bn'
                  ? 'রোগীর মন্তব্য প্রদর্শন করুন (Show Patient Testimonials)'
                  : 'Show Patient Testimonials'}
              </span>
              <span className="block text-xs text-muted-foreground">
                {locale === 'bn'
                  ? 'ডিফল্ট অবস্থা: বন্ধ (BM&DC নীতিমালার সাথে সামঞ্জস্যপূর্ণ)'
                  : 'Default: OFF (recommended for BM&DC compliance)'}
              </span>
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
              showTestimonials
                ? 'bg-[#F2B441] text-[#0B3B40]'
                : 'bg-success/15 text-foreground'
            }`}
          >
            {showTestimonials ? (
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden={true} />
            ) : (
              <ShieldCheck
                className="h-3.5 w-3.5 text-success"
                aria-hidden={true}
              />
            )}
            <span>
              {showTestimonials
                ? locale === 'bn'
                  ? 'চালু (পর্যালোচনা প্রয়োজন)'
                  : 'Enabled (Review Required)'
                : locale === 'bn'
                  ? 'বন্ধ (নিরাপদ ডিফল্ট)'
                  : 'OFF (Safe Default)'}
            </span>
          </span>
        </label>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-foreground px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
            ) : (
              <Save className="h-4 w-4 shrink-0" aria-hidden={true} />
            )}
            <span>
              {saving
                ? locale === 'bn'
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : locale === 'bn'
                  ? 'সব পরিবর্তন সংরক্ষণ করুন'
                  : 'Save All Settings'}
            </span>
          </button>
        </div>
      </section>
    </form>
  );
}

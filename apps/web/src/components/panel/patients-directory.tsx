'use client';

import { useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Camera,
  Download,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Lock,
  Phone,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Chamber, Gender, VisitType } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
} from '@/components/site/formatters';
import type { Actor } from '@/server/adapters/types';
import type { PatientSearchResult } from './types';

export interface PatientsDirectoryProps {
  actor: Actor;
  initialPatients: PatientSearchResult[];
  chambers: Chamber[];
  canViewPrivateNotes: boolean;
  canViewReports?: boolean;
  canCapturePrescription?: boolean;
  initialQuery?: string;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function formatFileSize(bytes: number, locale: 'en' | 'bn'): string {
  if (bytes >= 1024 * 1024) {
    const mb = (bytes / (1024 * 1024)).toFixed(1);
    return locale === 'bn' ? `${formatDigits(mb, 'bn')} এমবি` : `${mb} MB`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return locale === 'bn' ? `${formatDigits(kb, 'bn')} কেবি` : `${kb} KB`;
}

function getGenderLabel(
  gender: Gender | undefined,
  locale: 'en' | 'bn',
): string {
  if (!gender) return locale === 'bn' ? 'অনির্দিষ্ট' : 'Unspecified';
  const labels: Record<Gender, { en: string; bn: string }> = {
    male: { en: 'Male', bn: 'পুরুষ' },
    female: { en: 'Female', bn: 'মহিলা' },
    other: { en: 'Other', bn: 'অন্যান্য' },
  };
  return labels[gender][locale];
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
 * Family-aware patient directory with phone/patientNo search, per-chamber smart fee
 * suggestion pills (New / Follow-up / Free Report), visit timeline, and Add Family Member modal.
 */
export function PatientsDirectory({
  actor,
  initialPatients,
  chambers,
  canViewPrivateNotes,
  canViewReports,
  canCapturePrescription,
  initialQuery = '',
}: PatientsDirectoryProps) {
  const { locale } = useI18n();
  const effectiveCanViewReports =
    canViewReports ?? actor.role !== 'assistant';
  const effectiveCanCapturePrescription =
    canCapturePrescription ?? actor.role !== 'assistant';
  const [patients, setPatients] =
    useState<PatientSearchResult[]>(initialPatients);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Add Family Member modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberAge, setMemberAge] = useState('');
  const [memberGender, setMemberGender] = useState<Gender>('female');
  const [memberPhone, setMemberPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Report signed view & prescription photo upload state
  const [openingReportId, setOpeningReportId] = useState<string | null>(null);
  const [uploadingRxAppointmentId, setUploadingRxAppointmentId] = useState<
    string | null
  >(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const rxInputRef = useRef<HTMLInputElement | null>(null);
  const pendingRxAppointmentIdRef = useRef<string | null>(null);

  const chamberMap = new Map(chambers.map((c) => [c.id, c]));

  async function runSearch(query: string) {
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(
        `/api/v1/panel/patients?q=${encodeURIComponent(query.trim())}`,
        { cache: 'no-store' },
      );
      const data = (await res.json()) as {
        patients?: PatientSearchResult[];
        error?: { message?: string };
      };
      if (!res.ok) {
        setSearchError(
          data.error?.message ??
            (locale === 'bn'
              ? 'রোগী খুঁজতে সমস্যা হয়েছে।'
              : 'Failed to search patients.'),
        );
        return;
      }
      setPatients(data.patients ?? []);
    } catch {
      setSearchError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে খোঁজা যায়নি।'
          : 'Network error while searching patients.',
      );
    } finally {
      setSearching(false);
    }
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    void runSearch(searchQuery);
  }

  function openAddModal(prefillPhone?: string) {
    const candidate =
      prefillPhone ?? (/^01\d{9}$/.test(searchQuery.trim()) ? searchQuery.trim() : '');
    if (candidate) {
      setMemberPhone(candidate);
    }
    setFormError(null);
    setModalOpen(true);
  }

  async function handleCreateMember(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setNotice(null);

    const parsedAge = Number.parseInt(memberAge, 10);
    if (!Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      setFormError(
        locale === 'bn'
          ? 'সঠিক বয়স লিখুন (০ থেকে ১২০)।'
          : 'Enter a valid age between 0 and 120.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/panel/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: memberName.trim(),
          age: parsedAge,
          gender: memberGender,
          phone: memberPhone.trim(),
        }),
      });
      const data = (await res.json()) as {
        patient?: { patientNo: string; name: string; phone: string };
        error?: { message?: string };
      };
      if (!res.ok) {
        setFormError(
          data.error?.message ??
            (locale === 'bn'
              ? 'রোগী যোগ করা যায়নি।'
              : 'Could not register family member.'),
        );
        return;
      }

      const created = data.patient;
      setModalOpen(false);
      setMemberName('');
      setMemberAge('');
      setMemberGender('female');
      setMemberPhone('');
      setNotice(
        created
          ? locale === 'bn'
            ? `${created.name} (${created.patientNo}) সফলভাবে নিবন্ধিত হয়েছে।`
            : `${created.name} (${created.patientNo}) registered successfully.`
          : locale === 'bn'
            ? 'নতুন সদস্য যোগ হয়েছে।'
            : 'Family member registered.',
      );

      const nextQuery = created?.phone ?? searchQuery;
      setSearchQuery(nextQuery);
      await runSearch(nextQuery);
    } catch {
      setFormError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে সংরক্ষণ হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : 'Network error while saving patient. Your inputs are preserved.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenSignedReport(reportId: string) {
    setMediaError(null);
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
        setMediaError(
          data.error?.message ??
            (locale === 'bn'
              ? 'রিপোর্ট খোলার নিরাপদ লিংক তৈরি করা যায়নি।'
              : 'Could not generate a secure report viewing link.'),
        );
        return;
      }
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch {
      setMediaError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে রিপোর্ট খোলা যায়নি।'
          : 'Network error while opening report.',
      );
    } finally {
      setOpeningReportId(null);
    }
  }

  function triggerPrescriptionPicker(appointmentId: string) {
    setMediaError(null);
    pendingRxAppointmentIdRef.current = appointmentId;
    if (rxInputRef.current) {
      rxInputRef.current.value = '';
      rxInputRef.current.click();
    }
  }

  async function handlePrescriptionFileSelected(file: File | null) {
    const appointmentId = pendingRxAppointmentIdRef.current;
    if (!file || !appointmentId) return;

    setMediaError(null);
    setNotice(null);

    if (file.size > MAX_UPLOAD_BYTES) {
      setMediaError(
        locale === 'bn'
          ? 'প্রেসক্রিপশন ছবির আকার সর্বোচ্চ ৫ এমবি হতে পারবে।'
          : 'Prescription file must not exceed 5 MB.',
      );
      return;
    }

    if (!ALLOWED_UPLOAD_MIMES.has(file.type)) {
      setMediaError(
        locale === 'bn'
          ? 'শুধুমাত্র JPG, PNG, WebP বা PDF ফাইল অনুমোদিত।'
          : 'Only JPEG, PNG, WebP, or PDF files are accepted.',
      );
      return;
    }

    setUploadingRxAppointmentId(appointmentId);
    try {
      const formData = new FormData();
      formData.append('appointmentId', appointmentId);
      formData.append('file', file);

      const res = await fetch('/api/v1/panel/prescriptions', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        setMediaError(
          data.error?.message ??
            (locale === 'bn'
              ? 'প্রেসক্রিপশন ছবি আপলোড করা যায়নি।'
              : 'Could not upload prescription photo.'),
        );
        return;
      }

      setNotice(
        locale === 'bn'
          ? 'প্রেসক্রিপশন ছবি নিরাপদে সংরক্ষিত হয়েছে।'
          : 'Prescription photo captured and saved securely.',
      );
      await runSearch(searchQuery);
    } catch {
      setMediaError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে প্রেসক্রিপশন ছবি সংরক্ষণ হয়নি।'
          : 'Network error while uploading prescription photo.',
      );
    } finally {
      setUploadingRxAppointmentId(null);
      pendingRxAppointmentIdRef.current = null;
    }
  }

  const csvExportHref = `/api/v1/panel/export/csv?type=patients${
    searchQuery.trim()
      ? `&q=${encodeURIComponent(searchQuery.trim())}`
      : ''
  }`;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">
              {locale === 'bn'
                ? 'রোগীর তালিকা ও পারিবারিক প্রোফাইল'
                : 'Patient Directory & Family Profiles'}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'একই মোবাইল নম্বরে পরিবারের আলাদা সদস্য (PAT-xxxx), ভিজিটের ইতিহাস ও ফ্রি/ফলো-আপ ফি পরামর্শ দেখুন।'
                : 'Search by phone or PAT number to view separate family members, visit history, and smart fee suggestions.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={csvExportHref}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Download className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
              <span>{locale === 'bn' ? 'সিএসভি ডাউনলোড' : 'Export CSV'}</span>
            </a>

            <button
              type="button"
              onClick={() => openAddModal()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <UserPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'পরিবারের সদস্য যোগ করুন'
                  : 'Add Family Member'}
              </span>
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="mt-4 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden={true}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={
                locale === 'bn'
                  ? 'ফোন নম্বর, PAT নম্বর বা নাম দিয়ে খুঁজুন'
                  : 'Search by phone, PAT number, or name'
              }
              placeholder={
                locale === 'bn'
                  ? 'ফোন নম্বর (যেমন 01711000001), PAT-0001 বা নাম...'
                  : 'Phone (e.g. 01711000001), PAT-0001, or patient name...'
              }
              className="min-h-[44px] w-full rounded-xl border border-border bg-background py-2 pr-3 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={searching}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {searching ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
              ) : (
                <Search className="h-4 w-4" aria-hidden={true} />
              )}
              <span>{locale === 'bn' ? 'খুঁজুন' : 'Search'}</span>
            </button>

            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  void runSearch('');
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <X className="h-4 w-4" aria-hidden={true} />
                <span>{locale === 'bn' ? 'সব দেখুন' : 'Clear'}</span>
              </button>
            ) : null}
          </div>
        </form>

        {searchError ? (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2.5 text-sm font-medium text-[var(--danger)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{searchError}</span>
          </div>
        ) : null}

        {mediaError ? (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2.5 text-sm font-medium text-[var(--danger)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{mediaError}</span>
          </div>
        ) : null}

        {notice ? (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-xl border border-[#2E7D4F]/30 bg-[#E8F5EE] px-3.5 py-2.5 text-sm font-medium text-[var(--success)]"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{notice}</span>
          </div>
        ) : null}

        <input
          ref={rxInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          aria-label={
            locale === 'bn'
              ? 'প্রেসক্রিপশন ছবি নির্বাচন করুন'
              : 'Select prescription photo'
          }
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            void handlePrescriptionFileSelected(file);
          }}
        />
      </section>

      {patients.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface p-8 text-center shadow-xs">
          <Users className="mx-auto h-8 w-8 text-primary" aria-hidden={true} />
          <h2 className="mt-3 text-lg font-bold text-foreground">
            {locale === 'bn'
              ? 'কোনো রোগী খুঁজে পাওয়া যায়নি'
              : 'No Matching Patients Found'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'সঠিক মোবাইল নম্বর বা PAT নম্বর দিয়ে খুঁজুন অথবা নতুন পারিবারিক সদস্য নিবন্ধন করুন।'
              : 'Try searching another mobile number or PAT ID, or register a new family member.'}
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {patients.map((patient) => (
            <article
              key={patient.id}
              data-testid={`patient-card-${patient.patientNo}`}
              className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-full border border-primary/30 bg-muted px-2.5 py-0.5 text-xs font-bold text-primary tabular-nums">
                        {patient.patientNo}
                      </span>
                      <h2 className="text-lg font-bold text-foreground">
                        {patient.name}
                      </h2>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                      <span>
                        {formatDigits(patient.age, locale)}{' '}
                        {locale === 'bn' ? 'বছর' : 'yrs'} ·{' '}
                        {getGenderLabel(patient.gender, locale)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                        <Phone className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                        {formatDigits(patient.phone, locale)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openAddModal(patient.phone)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-muted px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                    <span>
                      {locale === 'bn' ? 'সদস্য যোগ' : 'Add Member'}
                    </span>
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                    {locale === 'bn' ? 'শেষ ভিজিট:' : 'Last visit:'}{' '}
                    <strong className="text-foreground">
                      {patient.lastVisitAt
                        ? formatDateLabel(
                            patient.lastVisitAt.slice(0, 10),
                            locale,
                          )
                        : locale === 'bn'
                          ? 'প্রথমবার'
                          : 'First visit'}
                    </strong>
                  </span>

                  {patient.noShowCount > 0 ? (
                    <span className="inline-flex items-center rounded-full border border-[#D99B26] bg-[var(--warning)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--foreground)]">
                      {locale === 'bn' ? 'অনুপস্থিত:' : 'No-shows:'}{' '}
                      {formatDigits(patient.noShowCount, locale)}
                    </span>
                  ) : null}
                </div>

                {/* Per-chamber smart fee suggestion badges */}
                <div className="mt-4 space-y-2.5">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {locale === 'bn'
                      ? 'চেম্বারভিত্তিক স্মার্ট ফি পরামর্শ'
                      : 'Smart Fee Suggestions by Chamber'}
                  </p>
                  {chambers.map((chamber) => {
                    const suggestion = patient.feeSuggestions[chamber.id];
                    if (!suggestion) return null;

                    const hasFreeReport =
                      suggestion.report.reason === 'free_report_window';
                    const hasFollowUp =
                      suggestion.followUp.reason === 'follow_up_window';

                    return (
                      <div
                        key={chamber.id}
                        className="rounded-xl border border-border bg-background/70 p-3"
                      >
                        <p className="text-xs font-semibold text-foreground">
                          {chamber.name[locale]}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 tabular-nums">
                          {hasFreeReport ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#2E7D4F]/30 bg-[#E8F5EE] px-2.5 py-1 text-xs font-semibold text-[var(--success)]">
                              <Sparkles className="h-3 w-3 shrink-0" aria-hidden={true} />
                              <span>
                                {locale === 'bn' ? 'ফ্রি রিপোর্ট' : 'Free Report'} ·{' '}
                                {formatBdt(
                                  suggestion.report.suggestedFee,
                                  locale,
                                )}
                              </span>
                            </span>
                          ) : null}

                          {hasFollowUp ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-muted px-2.5 py-1 text-xs font-semibold text-primary">
                              <span>
                                {locale === 'bn' ? 'ফলো-আপ' : 'Follow-up'} ·{' '}
                                {formatBdt(
                                  suggestion.followUp.suggestedFee,
                                  locale,
                                )}
                              </span>
                            </span>
                          ) : null}

                          <span className="inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-foreground">
                            {locale === 'bn' ? 'নতুন' : 'New'} ·{' '}
                            {formatBdt(
                              suggestion.newVisit.suggestedFee,
                              locale,
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Visit History Timeline */}
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                      <History className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                      {locale === 'bn' ? 'ভিজিটের ইতিহাস' : 'Visit History'}
                    </span>
                    {!canViewPrivateNotes ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Lock className="h-3 w-3 shrink-0" aria-hidden={true} />
                        {locale === 'bn'
                          ? 'ডাক্তারের নোট গোপন'
                          : 'Private notes hidden'}
                      </span>
                    ) : null}
                  </div>

                  {patient.visits.length === 0 ? (
                    <p className="rounded-xl border border-border/70 bg-background/50 px-3 py-2 text-xs text-muted-foreground">
                      {locale === 'bn'
                        ? 'পূর্ববর্তী কোনো সম্পন্ন ভিজিট রেকর্ড নেই।'
                        : 'No completed visit records yet.'}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {patient.visits.map((visit) => {
                        const chamber = chamberMap.get(visit.chamberId);
                        return (
                          <li
                            key={visit.id}
                            className="rounded-xl border border-border bg-background/60 p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-foreground">
                                {getVisitTypeLabel(visit.visitType, locale)}
                                {chamber ? ` · ${chamber.name[locale]}` : ''}
                              </span>
                              <span className="text-muted-foreground tabular-nums">
                                {formatDateLabel(
                                  visit.createdAt.slice(0, 10),
                                  locale,
                                )}
                              </span>
                            </div>

                            {canViewPrivateNotes && visit.doctorNote ? (
                              <p className="mt-1.5 flex items-start gap-1.5 text-foreground">
                                <FileText
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                                  aria-hidden={true}
                                />
                                <span>{visit.doctorNote}</span>
                              </p>
                            ) : null}

                            {visit.followUpDate ? (
                              <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                                {locale === 'bn'
                                  ? 'পরবর্তী ফলো-আপ:'
                                  : 'Follow-up due:'}{' '}
                                {formatDateLabel(visit.followUpDate, locale)}
                              </p>
                            ) : null}

                            {(() => {
                              const inChamberScope =
                                actor.role !== 'assistant' ||
                                actor.chamberIds.includes(visit.chamberId);
                              if (!inChamberScope) return null;
                              const showViewRx =
                                Boolean(visit.prescriptionPath) &&
                                (effectiveCanViewReports ||
                                  effectiveCanCapturePrescription);
                              if (
                                !showViewRx &&
                                !effectiveCanCapturePrescription
                              ) {
                                return null;
                              }
                              return (
                                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                  {showViewRx ? (
                                    <a
                                      href={`/api/v1/panel/prescriptions/${encodeURIComponent(visit.id)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                                    >
                                      <ExternalLink
                                        className="h-3.5 w-3.5 text-primary"
                                        aria-hidden={true}
                                      />
                                      <span>
                                        {locale === 'bn'
                                          ? 'প্রেসক্রিপশন দেখুন'
                                          : 'View Prescription'}
                                      </span>
                                    </a>
                                  ) : null}

                                  {effectiveCanCapturePrescription ? (
                                    <button
                                      type="button"
                                      disabled={
                                        uploadingRxAppointmentId ===
                                        visit.appointmentId
                                      }
                                      onClick={() =>
                                        triggerPrescriptionPicker(
                                          visit.appointmentId,
                                        )
                                      }
                                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                                    >
                                      {uploadingRxAppointmentId ===
                                      visit.appointmentId ? (
                                        <Loader2
                                          className="h-3.5 w-3.5 animate-spin text-primary"
                                          aria-hidden={true}
                                        />
                                      ) : (
                                        <Camera
                                          className="h-3.5 w-3.5 text-primary"
                                          aria-hidden={true}
                                        />
                                      )}
                                      <span>
                                        {visit.prescriptionPath
                                          ? locale === 'bn'
                                            ? 'প্রেসক্রিপশন পরিবর্তন'
                                            : 'Replace Rx Photo'
                                          : locale === 'bn'
                                            ? 'প্রেসক্রিপশন ছবি তুলুন'
                                            : 'Capture Rx Photo'}
                                      </span>
                                    </button>
                                  ) : null}
                                </div>
                              );
                            })()}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Lab Reports (gated by canViewReports) */}
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                      <FileText
                        className="h-3.5 w-3.5 text-primary"
                        aria-hidden={true}
                      />
                      {locale === 'bn' ? 'ল্যাব রিপোর্ট' : 'Lab Reports'}
                    </span>
                    {!effectiveCanViewReports ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Lock className="h-3 w-3 shrink-0" aria-hidden={true} />
                        {locale === 'bn'
                          ? 'রিপোর্ট দেখার অনুমতি নেই'
                          : 'Reports restricted'}
                      </span>
                    ) : null}
                  </div>

                  {effectiveCanViewReports ? (
                    (patient.reports?.length ?? 0) === 0 ? (
                      <p className="rounded-xl border border-border/70 bg-background/50 px-3 py-2 text-xs text-muted-foreground">
                        {locale === 'bn'
                          ? 'কোনো আপলোডকৃত রিপোর্ট নেই।'
                          : 'No uploaded lab reports.'}
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {(patient.reports ?? []).map((report) => (
                          <li
                            key={report.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-foreground">
                                {report.fileName}
                              </p>
                              <p className="text-[11px] text-muted-foreground tabular-nums">
                                {formatFileSize(report.size, locale)} ·{' '}
                                {formatDateLabel(
                                  report.createdAt.slice(0, 10),
                                  locale,
                                )}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={openingReportId === report.id}
                              onClick={() =>
                                void handleOpenSignedReport(report.id)
                              }
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                            >
                              {openingReportId === report.id ? (
                                <Loader2
                                  className="h-3.5 w-3.5 animate-spin text-primary"
                                  aria-hidden={true}
                                />
                              ) : (
                                <ExternalLink
                                  className="h-3.5 w-3.5 text-primary"
                                  aria-hidden={true}
                                />
                              )}
                              <span>
                                {locale === 'bn'
                                  ? 'নিরাপদে দেখুন'
                                  : 'View Report'}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : null}
                </div>

                {/* Recent Appointments */}
                {patient.appointments.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {locale === 'bn'
                        ? 'সাম্প্রতিক সিরিয়াল'
                        : 'Recent Serials'}
                    </p>
                    <ul className="space-y-1.5">
                      {patient.appointments.slice(0, 3).map((apt) => {
                        const hasVisit = patient.visits.some(
                          (v) => v.appointmentId === apt.id,
                        );
                        const inAptChamberScope =
                          actor.role !== 'assistant' ||
                          actor.chamberIds.includes(apt.chamberId);
                        const canCaptureOnApt =
                          effectiveCanCapturePrescription &&
                          inAptChamberScope &&
                          !hasVisit &&
                          apt.status !== 'cancelled' &&
                          apt.status !== 'no_show';
                        return (
                          <li
                            key={apt.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-surface px-3 py-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2 tabular-nums">
                              <span className="font-bold text-primary">
                                #{formatDigits(apt.serial, locale)}
                              </span>
                              <span className="text-foreground">
                                {getVisitTypeLabel(apt.visitType, locale)}
                              </span>
                              <span className="text-muted-foreground">
                                {formatDateLabel(
                                  apt.createdAt.slice(0, 10),
                                  locale,
                                )}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge status={apt.status} locale={locale} />
                              {canCaptureOnApt ? (
                                <button
                                  type="button"
                                  disabled={
                                    uploadingRxAppointmentId === apt.id
                                  }
                                  onClick={() =>
                                    triggerPrescriptionPicker(apt.id)
                                  }
                                  className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-border bg-muted px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                                >
                                  {uploadingRxAppointmentId === apt.id ? (
                                    <Loader2
                                      className="h-3.5 w-3.5 animate-spin text-primary"
                                      aria-hidden={true}
                                    />
                                  ) : (
                                    <Camera
                                      className="h-3.5 w-3.5 text-primary"
                                      aria-hidden={true}
                                    />
                                  )}
                                  <span>
                                    {locale === 'bn'
                                      ? 'প্রেসক্রিপশন ছবি'
                                      : 'Rx Photo'}
                                  </span>
                                </button>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </div>
            </article>
          ))}
        </section>
      )}

      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-family-member-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3B40]/40 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-lg">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <h2
                id="add-family-member-title"
                className="text-lg font-bold text-foreground"
              >
                {locale === 'bn'
                  ? 'নতুন পারিবারিক সদস্য যোগ করুন'
                  : 'Add Family Member'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={locale === 'bn' ? 'বন্ধ করুন' : 'Close dialog'}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            </div>

            <form onSubmit={handleCreateMember} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="family-member-name"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'সদস্যের পূর্ণ নাম' : 'Member Full Name'}
                </label>
                <input
                  id="family-member-name"
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="family-member-age"
                    className="mb-1 block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'বয়স' : 'Age'}
                  </label>
                  <input
                    id="family-member-age"
                    type="number"
                    min={0}
                    max={120}
                    required
                    value={memberAge}
                    onChange={(e) => setMemberAge(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="family-member-gender"
                    className="mb-1 block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'লিঙ্গ' : 'Gender'}
                  </label>
                  <select
                    id="family-member-gender"
                    value={memberGender}
                    onChange={(e) => setMemberGender(e.target.value as Gender)}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <option value="female">
                      {locale === 'bn' ? 'মহিলা' : 'Female'}
                    </option>
                    <option value="male">
                      {locale === 'bn' ? 'পুরুষ' : 'Male'}
                    </option>
                    <option value="other">
                      {locale === 'bn' ? 'অন্যান্য' : 'Other'}
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="family-member-phone"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn'
                    ? 'মোবাইল নম্বর (১১ সংখ্যা)'
                    : 'Mobile Number (11 digits)'}
                </label>
                <input
                  id="family-member-phone"
                  type="tel"
                  required
                  placeholder="01711000001"
                  value={memberPhone}
                  onChange={(e) => setMemberPhone(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>

              {formError ? (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-3 py-2 text-xs font-medium text-[var(--danger)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>{formError}</span>
                </div>
              ) : null}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {locale === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
                  ) : (
                    <UserPlus className="h-4 w-4" aria-hidden={true} />
                  )}
                  <span>
                    {locale === 'bn' ? 'সদস্য সংরক্ষণ করুন' : 'Save Member'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

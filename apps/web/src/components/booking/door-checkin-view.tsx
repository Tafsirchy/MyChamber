'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MapPin,
  QrCode,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { DoorRequest, Gender, VisitType } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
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
import type { DoorChamberInfo } from '@/server/services/reminder-service';

export interface DoorCheckinViewProps {
  chamberSlug: string;
  initialInfo: DoorChamberInfo | null;
  unavailableCode?: 'DOOR_QR_NOT_SUPPORTED' | 'CHAMBER_NOT_FOUND';
  unavailableMessage?: string;
}

/**
 * Walk-In Door QR self-registration page for `'full'` personal chambers.
 * No OTP required — creates a `pending_door` request awaiting assistant approval.
 */
export function DoorCheckinView({
  chamberSlug,
  initialInfo,
  unavailableCode,
  unavailableMessage,
}: DoorCheckinViewProps) {
  const { locale } = useI18n();

  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [phone, setPhone] = useState('');
  const [visitType, setVisitType] = useState<VisitType>('new');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<DoorRequest | null>(
    null,
  );

  const parsedAge = age.trim() === '' ? NaN : Number.parseInt(age, 10);
  const requiresGuardian = Number.isFinite(parsedAge) && parsedAge < 18;

  if (!initialInfo || unavailableCode) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-primary">
            <Info className="h-6 w-6" aria-hidden={true} />
          </div>
          <h1 className="text-xl font-bold text-foreground">
            {unavailableCode === 'DOOR_QR_NOT_SUPPORTED'
              ? locale === 'bn'
                ? 'এই চেম্বারে ডোর কিউআর ওয়াক-ইন চালু নেই'
                : 'Door QR Walk-In Not Available Here'
              : locale === 'bn'
                ? 'চেম্বার পাওয়া যায়নি'
                : 'Chamber Not Found'}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {unavailableCode === 'DOOR_QR_NOT_SUPPORTED'
              ? locale === 'bn'
                ? 'ডোর কিউআর ওয়াক-ইন নিবন্ধন শুধুমাত্র পূর্ণ ব্যবস্থাপনার ব্যক্তিগত চেম্বারের জন্য চালু থাকে। অনুগ্রহ করে অনলাইন সিরিয়াল বুকিং ব্যবহার করুন অথবা চেম্বারের ডেস্কে যোগাযোগ করুন।'
                : 'Door QR walk-in self-registration is only enabled for full-management personal chambers. Please use online serial booking or contact the chamber reception desk.'
              : (unavailableMessage ??
                (locale === 'bn'
                  ? 'অনুরোধকৃত চেম্বারটি খুঁজে পাওয়া যায়নি।'
                  : 'The requested chamber could not be found.'))}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Link
              href="/book"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'অনলাইন সিরিয়াল নিন' : 'Book Serial Online'}
              </span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'হোম পেজে ফিরুন' : 'Back to Home'}</span>
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const { doctor, chamber, session, walkInRemaining } = initialInfo;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = patientName.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      setErrorMessage(
        locale === 'bn'
          ? 'রোগীর পূর্ণ নাম (কমপক্ষে ২ অক্ষর) লিখুন।'
          : 'Please enter the patient full name (at least 2 characters).',
      );
      return;
    }

    if (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      setErrorMessage(
        locale === 'bn'
          ? 'সঠিক বয়স (০–১২০ বছর) লিখুন।'
          : 'Please enter a valid age between 0 and 120.',
      );
      return;
    }

    if (!/^01[3-9]\d{8}$/.test(trimmedPhone)) {
      setErrorMessage(
        locale === 'bn'
          ? '১১ সংখ্যার বৈধ বাংলাদেশি মোবাইল নম্বর (01XXXXXXXXX) লিখুন।'
          : 'Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).',
      );
      return;
    }

    if (requiresGuardian && !guardianConsent) {
      setErrorMessage(
        locale === 'bn'
          ? '১৮ বছরের কম বয়সী রোগীর জন্য অভিভাবকের সম্মতি আবশ্যক।'
          : 'Guardian consent is required for patients under 18.',
      );
      return;
    }

    if (!privacyConsent) {
      setErrorMessage(
        locale === 'bn'
          ? 'নিবন্ধন জমা দিতে গোপনীয়তা নীতিতে সম্মতি দিন।'
          : 'Please accept the privacy consent to submit your walk-in request.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/v1/public/door/${encodeURIComponent(chamberSlug)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(session ? { sessionId: session.id } : {}),
            patientName: trimmedName,
            age: parsedAge,
            ...(gender ? { gender } : {}),
            phone: trimmedPhone,
            visitType,
            ...(chiefComplaint.trim()
              ? { chiefComplaint: chiefComplaint.trim() }
              : {}),
            privacyConsent: true,
            ...(requiresGuardian ? { guardianConsent: true } : {}),
          }),
        },
      );

      const payload = (await res.json()) as {
        doorRequest?: DoorRequest;
        error?: { message?: string };
      };

      if (!res.ok || !payload.doorRequest) {
        setErrorMessage(
          payload.error?.message ??
            (locale === 'bn'
              ? 'ওয়াক-ইন অনুরোধ জমা দেওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not submit walk-in request. Please review your details and try again.'),
        );
        return;
      }

      setSubmittedRequest(payload.doorRequest);
    } catch {
      setErrorMessage(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটি হয়েছে। আপনার তথ্য অক্ষত আছে — আবার চেষ্টা করুন।'
          : 'Network error. Your entered details are preserved — please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetForAnother() {
    setSubmittedRequest(null);
    setPatientName('');
    setAge('');
    setGender('');
    setChiefComplaint('');
    setGuardianConsent(false);
    setErrorMessage(null);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      {/* Chamber & Session Banner */}
      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
        <div className="border-b border-border bg-primary px-5 py-4 text-primary-foreground sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-white/90">
              <QrCode className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'ডোর কিউআর ওয়াক-ইন চেক-ইন'
                  : 'Door QR Walk-In Check-In'}
              </span>
            </div>
            {doctor.isDemo ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden={true} />
                <span>{locale === 'bn' ? 'ডেমো' : 'DEMO'}</span>
              </span>
            ) : null}
          </div>
          <h1 className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">
            {chamber.name[locale]}
          </h1>
          <p className="mt-0.5 text-sm text-white/90">
            {doctor.name[locale]} · {doctor.specialty[locale]}
          </p>
        </div>

        <div className="space-y-3 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <BookingModeBadge mode={chamber.bookingMode} locale={locale} />
            {session ? (
              <SessionStatusBadge status={session.status} locale={locale} />
            ) : null}
          </div>

          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <MapPin
              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
              aria-hidden={true}
            />
            <span>{chamber.address[locale]}</span>
          </p>

          {session ? (
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-muted/60 p-3.5 text-xs sm:grid-cols-3">
              <div>
                <p className="font-medium text-muted-foreground">
                  {locale === 'bn' ? 'আজকের সেশন' : "Today's Session"}
                </p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {formatDateLabel(session.date, locale)}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-muted-foreground tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                  {formatTime12h(session.startTime, locale)} –{' '}
                  {formatTime12h(session.endTime, locale)}
                </p>
              </div>
              <div>
                <p className="font-medium text-muted-foreground">
                  {locale === 'bn' ? 'বর্তমান সিরিয়াল' : 'Now Serving'}
                </p>
                <p className="mt-0.5 text-lg font-bold text-primary tabular-nums">
                  #{formatDigits(session.currentSerial, locale)}
                </p>
              </div>
              <div>
                <p className="font-medium text-muted-foreground">
                  {locale === 'bn' ? 'ওয়াক-ইন বাকি' : 'Walk-In Slots Left'}
                </p>
                <p className="mt-0.5 text-lg font-bold text-foreground tabular-nums">
                  {formatDigits(walkInRemaining, locale)} /{' '}
                  {formatDigits(session.walkInCapacity, locale)}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/70 p-3.5 text-sm text-foreground">
              <Building2
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden={true}
              />
              <span>
                {locale === 'bn'
                  ? 'এই চেম্বারে আজকের কোনো খোলা সেশন পাওয়া যায়নি। পরবর্তী সেশনের জন্য অনলাইন বুকিং দেখুন।'
                  : 'No open session is scheduled today at this chamber. Please check upcoming sessions on the online booking page.'}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Submitted Confirmation State */}
      {submittedRequest ? (
        <section
          role="status"
          className="space-y-4 rounded-2xl border border-[#2E7D4F]/30 bg-surface p-6 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F5EE] text-[var(--success)]">
              <CheckCircle2 className="h-6 w-6" aria-hidden={true} />
            </span>
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#D99B26] bg-[var(--warning)]/30 px-2.5 py-0.5 text-xs font-semibold text-foreground">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                {locale === 'bn'
                  ? 'সহকারীর অনুমোদনের অপেক্ষায়'
                  : 'Pending Assistant Approval'}
              </span>
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'আপনার ওয়াক-ইন অনুরোধ জমা হয়েছে'
                  : 'Walk-In Request Submitted'}
              </h2>
              <p className="text-sm text-muted-foreground">
                {locale === 'bn'
                  ? 'কোনো ওটিপি লাগেনি। চেম্বার ডেস্ক আপনার অনুরোধ অনুমোদন করার সাথে সাথে আপনার সিরিয়াল নম্বর নির্ধারিত হবে এবং এসএমএসে জানানো হবে।'
                  : 'No OTP was needed. Once the chamber assistant approves your request at the desk, your serial number will be assigned and sent via SMS.'}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-background p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-muted-foreground">
                {locale === 'bn' ? 'রোগীর নাম' : 'Patient Name'}
              </dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {submittedRequest.patientName}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">
                {locale === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}
              </dt>
              <dd className="mt-0.5 font-mono font-semibold text-foreground tabular-nums">
                {submittedRequest.phone}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">
                {locale === 'bn' ? 'বয়স ও ভিজিট' : 'Age & Visit Type'}
              </dt>
              <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                {formatDigits(submittedRequest.age, locale)}{' '}
                {locale === 'bn' ? 'বছর' : 'yrs'} ·{' '}
                {submittedRequest.visitType === 'new'
                  ? locale === 'bn'
                    ? 'নতুন রোগী'
                    : 'New Patient'
                  : submittedRequest.visitType === 'follow_up'
                    ? locale === 'bn'
                      ? 'ফলো-আপ'
                      : 'Follow-Up'
                    : locale === 'bn'
                      ? 'রিপোর্ট দেখানো'
                      : 'Report Review'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">
                {locale === 'bn' ? 'অনুরোধ আইডি' : 'Request Reference'}
              </dt>
              <dd className="mt-0.5 font-mono text-xs font-semibold text-primary">
                {submittedRequest.id.slice(0, 14)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/queue?chamberId=${encodeURIComponent(chamber.id)}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>
                {locale === 'bn' ? 'লাইভ সিরিয়াল দেখুন' : 'View Live Queue'}
              </span>
            </Link>
            <button
              type="button"
              onClick={handleResetForAnother}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <UserPlus className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'আরেকজন সদস্য নিবন্ধন করুন'
                  : 'Register Another Family Member'}
              </span>
            </button>
          </div>
        </section>
      ) : (
        /* Walk-In Self-Registration Form (No OTP) */
        <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-border bg-muted/60 px-3.5 py-3 text-xs leading-relaxed text-foreground">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
              aria-hidden={true}
            />
            <span>
              {locale === 'bn'
                ? 'চেম্বারের দরজায় উপস্থিত রোগীদের জন্য দ্রুত ওয়াক-ইন নিবন্ধন — কোনো ওটিপি প্রয়োজন নেই। জমা দেওয়ার পর সহকারী অনুমোদন করলে সিরিয়াল নিশ্চিত হবে।'
                : 'Fast walk-in self-registration for patients at the chamber door — no OTP required. Your serial is assigned once the desk assistant approves your request.'}
            </span>
          </div>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            noValidate
            className="space-y-4"
          >
            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-3 text-sm text-[var(--danger)]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden={true}
                />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="door-patient-name"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'রোগীর পূর্ণ নাম *' : 'Patient Full Name *'}
                </label>
                <input
                  id="door-patient-name"
                  type="text"
                  required
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder={
                    locale === 'bn'
                      ? 'যেমন: ফারহানা আক্তার'
                      : 'e.g., Farhana Akter'
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="door-patient-age"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'বয়স (বছর) *' : 'Age (Years) *'}
                </label>
                <input
                  id="door-patient-age"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={120}
                  required
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="35"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="door-patient-gender"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'লিঙ্গ (ঐচ্ছিক)' : 'Gender (Optional)'}
                </label>
                <select
                  id="door-patient-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender | '')}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <option value="">
                    {locale === 'bn' ? 'নির্বাচন করুন' : 'Select'}
                  </option>
                  <option value="male">
                    {locale === 'bn' ? 'পুরুষ' : 'Male'}
                  </option>
                  <option value="female">
                    {locale === 'bn' ? 'মহিলা' : 'Female'}
                  </option>
                  <option value="other">
                    {locale === 'bn' ? 'অন্যান্য' : 'Other'}
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="door-patient-phone"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn'
                    ? 'মোবাইল নম্বর (বাংলাদেশ) *'
                    : 'Mobile Number (Bangladesh) *'}
                </label>
                <input
                  id="door-patient-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 font-mono text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="door-visit-type"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'ভিজিটের ধরন *' : 'Visit Type *'}
                </label>
                <select
                  id="door-visit-type"
                  value={visitType}
                  onChange={(e) => setVisitType(e.target.value as VisitType)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <option value="new">
                    {locale === 'bn'
                      ? `নতুন রোগী (${formatBdt(chamber.fees.new, 'bn')})`
                      : `New Patient (${formatBdt(chamber.fees.new, 'en')})`}
                  </option>
                  <option value="follow_up">
                    {locale === 'bn'
                      ? `ফলো-আপ (${formatBdt(chamber.fees.followUp, 'bn')})`
                      : `Follow-Up (${formatBdt(chamber.fees.followUp, 'en')})`}
                  </option>
                  <option value="report">
                    {locale === 'bn'
                      ? `রিপোর্ট দেখানো (${formatBdt(chamber.fees.report, 'bn')})`
                      : `Report Review (${formatBdt(chamber.fees.report, 'en')})`}
                  </option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="door-chief-complaint"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn'
                    ? 'প্রধান সমস্যা (ঐচ্ছিক)'
                    : 'Chief Complaint (Optional)'}
                </label>
                <input
                  id="door-chief-complaint"
                  type="text"
                  maxLength={500}
                  value={chiefComplaint}
                  onChange={(e) => setChiefComplaint(e.target.value)}
                  placeholder={
                    locale === 'bn'
                      ? 'যেমন: জ্বর, বুক ধড়ফড়, প্রেশার চেক'
                      : 'e.g., Fever, BP follow-up, report review'
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>
            </div>

            {requiresGuardian ? (
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-[#D99B26] bg-[var(--warning)]/20 p-3 text-xs leading-relaxed text-foreground">
                <input
                  type="checkbox"
                  checked={guardianConsent}
                  onChange={(e) => setGuardianConsent(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
                />
                <span>
                  {locale === 'bn'
                    ? 'অভিভাবকের সম্মতি: রোগীর বয়স ১৮ বছরের কম হওয়ায় আমি অভিভাবক হিসেবে এই ওয়াক-ইন নিবন্ধনে সম্মতি দিচ্ছি। *'
                    : 'Guardian Consent: Since the patient is under 18, I confirm as parent/guardian that I consent to this walk-in registration. *'}
                </span>
              </label>
            ) : null}

            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3 text-xs leading-relaxed text-foreground">
              <input
                type="checkbox"
                checked={privacyConsent}
                onChange={(e) => setPrivacyConsent(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
              />
              <span>
                {locale === 'bn'
                  ? 'আমি সিরিয়াল নিবন্ধন ও এসএমএস আপডেটের জন্য আমার তথ্য চেম্বারে সংরক্ষণে সম্মতি দিচ্ছি। *'
                  : 'I consent to storing my details with this chamber for walk-in serial registration and SMS queue updates. *'}
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{locale === 'bn' ? 'ফিরে যান' : 'Back'}</span>
              </Link>

              {/* Single Primary Warm Coral Action Button on Patient Door QR Surface */}
              <button
                type="submit"
                disabled={submitting || !session}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-6 py-2.5 text-sm font-bold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
                ) : (
                  <UserPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
                )}
                <span>
                  {locale === 'bn'
                    ? 'ওয়াক-ইন সিরিয়াল অনুরোধ করুন'
                    : 'Request Walk-In Serial'}
                </span>
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

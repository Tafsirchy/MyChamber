'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  KeyRound,
  MapPin,
  MessageSquareText,
  Phone,
  RefreshCw,
  ShieldCheck,
  Ticket,
  UserRound,
} from 'lucide-react';
import {
  BD_PHONE_REGEX,
  type Gender,
  type VisitType,
} from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { BookingModeBadge } from '@/components/site/booking-mode-badge';
import {
  formatBdt,
  formatDateLabel,
  formatDigits,
  formatTime12h,
} from '@/components/site/formatters';
import type { PublicChamber, PublicSiteData } from '@/components/site/types';
import {
  SmsPreviewDrawer,
  type SimulatedSmsEntry,
} from './sms-preview-drawer';

export interface BookingWizardProps {
  data: PublicSiteData;
  initialChamberId?: string;
  initialSessionId?: string;
}

interface FieldErrors {
  patientName?: string;
  age?: string;
  phone?: string;
  email?: string;
  privacyConsent?: string;
  guardianConsent?: string;
  otpCode?: string;
}

interface OtpChallengeInfo {
  challengeId: string;
  phone: string;
  expiresAt: string;
  previewCode: string;
}

interface ConfirmedBookingState {
  serial: number;
  trackingToken: string;
  visitType: VisitType;
  feeExpected: number;
  patientName: string;
  chamberName: { en: string; bn: string };
  chamberAddress: { en: string; bn: string };
  sessionDate: string;
  startTime: string;
  endTime: string;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 3-step OTP serial booking wizard (<60s flow) with age<18 guardian consent,
 * simulated SMS preview drawer, and strict input preservation on error.
 */
export function BookingWizard({
  data,
  initialChamberId,
  initialSessionId,
}: BookingWizardProps) {
  const { locale } = useI18n();

  const bookableChambers = useMemo(
    () => data.chambers.filter((c) => c.bookingMode !== 'info_only'),
    [data.chambers],
  );

  const initialChamber = useMemo<PublicChamber | undefined>(() => {
    if (initialSessionId) {
      const targetSession = data.sessions.find((s) => s.id === initialSessionId);
      if (targetSession) {
        const matched = bookableChambers.find(
          (c) => c.id === targetSession.chamberId,
        );
        if (matched) return matched;
      }
    }
    if (initialChamberId) {
      const matched = bookableChambers.find((c) => c.id === initialChamberId);
      if (matched) return matched;
    }
    return bookableChambers[0];
  }, [bookableChambers, data.sessions, initialChamberId, initialSessionId]);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedChamberId, setSelectedChamberId] = useState<string>(
    initialChamber?.id ?? '',
  );

  const chamberSessions = useMemo(
    () =>
      data.sessions.filter(
        (s) =>
          s.chamberId === selectedChamberId &&
          s.status === 'open' &&
          s.onlineCapacity - s.onlineBooked > 0,
      ),
    [data.sessions, selectedChamberId],
  );

  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => {
    if (
      initialSessionId &&
      data.sessions.some(
        (s) =>
          s.id === initialSessionId &&
          s.chamberId === (initialChamber?.id ?? '') &&
          s.status === 'open' &&
          s.onlineCapacity - s.onlineBooked > 0,
      )
    ) {
      return initialSessionId;
    }
    const first = data.sessions.find(
      (s) =>
        s.chamberId === (initialChamber?.id ?? '') &&
        s.status === 'open' &&
        s.onlineCapacity - s.onlineBooked > 0,
    );
    return first?.id ?? '';
  });

  // Patient form state — preserved across Back/Next and NEVER reset on OTP/server errors
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [visitType, setVisitType] = useState<VisitType>('new');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);

  // OTP & booking submission state
  const [otpCode, setOtpCode] = useState('');
  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeInfo | null>(
    null,
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] =
    useState<ConfirmedBookingState | null>(null);

  // Simulated SMS Preview Drawer
  const [smsMessages, setSmsMessages] = useState<SimulatedSmsEntry[]>([]);
  const [smsDrawerOpen, setSmsDrawerOpen] = useState(false);

  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());

  const selectedChamber = useMemo(
    () => data.chambers.find((c) => c.id === selectedChamberId) ?? null,
    [data.chambers, selectedChamberId],
  );

  const selectedSession = useMemo(
    () => chamberSessions.find((s) => s.id === selectedSessionId) ?? null,
    [chamberSessions, selectedSessionId],
  );

  const parsedAge = age.trim() === '' ? Number.NaN : Number(age.trim());
  const isMinor =
    Number.isInteger(parsedAge) && parsedAge >= 0 && parsedAge < 18;

  const hasOtpForCurrentPhone =
    otpChallenge !== null && otpChallenge.phone === phone.trim();

  function handleSelectChamber(chamber: PublicChamber) {
    if (chamber.bookingMode === 'info_only') return;
    setSelectedChamberId(chamber.id);
    const firstOpen = data.sessions.find(
      (s) =>
        s.chamberId === chamber.id &&
        s.status === 'open' &&
        s.onlineCapacity - s.onlineBooked > 0,
    );
    setSelectedSessionId(firstOpen?.id ?? '');
    idempotencyKeyRef.current = createIdempotencyKey();
    setFormError(null);
  }

  function handleSelectSession(sessionId: string) {
    setSelectedSessionId(sessionId);
    idempotencyKeyRef.current = createIdempotencyKey();
    setFormError(null);
  }

  function validateStep2(): boolean {
    const errors: FieldErrors = {};
    const trimmedName = patientName.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      errors.patientName =
        locale === 'bn'
          ? 'রোগীর পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।'
          : 'Enter patient full name (at least 2 characters).';
    }

    if (
      age.trim() === '' ||
      !Number.isInteger(parsedAge) ||
      parsedAge < 0 ||
      parsedAge > 120
    ) {
      errors.age =
        locale === 'bn'
          ? '০ থেকে ১২০ এর মধ্যে সঠিক বয়স দিন।'
          : 'Enter a valid age between 0 and 120.';
    }

    if (!BD_PHONE_REGEX.test(trimmedPhone)) {
      errors.phone =
        locale === 'bn'
          ? '১১ সংখ্যার সঠিক বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).';
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email =
        locale === 'bn'
          ? 'সঠিক ইমেইল ঠিকানা দিন অথবা খালি রাখুন।'
          : 'Enter a valid email address or leave it blank.';
    }

    if (!privacyConsent) {
      errors.privacyConsent =
        locale === 'bn'
          ? 'সিরিয়াল বুকিংয়ের জন্য গোপনীয়তা নীতিতে সম্মতি প্রয়োজন।'
          : 'Please accept the privacy notice to continue.';
    }

    if (isMinor && !guardianConsent) {
      errors.guardianConsent =
        locale === 'bn'
          ? '১৮ বছরের কম বয়সী রোগীর জন্য অভিভাবকের সম্মতি আবশ্যক।'
          : 'Guardian consent is required for patients under 18.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function requestOtpForPhone(targetPhone: string): Promise<boolean> {
    setIsSendingOtp(true);
    setFormError(null);

    try {
      const response = await fetch('/api/v1/public/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: targetPhone }),
      });

      const payload = (await response.json()) as {
        challengeId?: string;
        phone?: string;
        expiresAt?: string;
        previewCode?: string;
        notification?: {
          id: string;
          recipientPhone: string;
          template: string;
          message: string;
          createdAt: string;
        };
        error?: { code?: string; message?: string };
      };

      if (!response.ok || !payload.challengeId) {
        setFormError(
          payload.error?.message ??
            (locale === 'bn'
              ? 'ওটিপি পাঠানো যায়নি। আবার চেষ্টা করুন।'
              : 'Could not send OTP. Please try again.'),
        );
        return false;
      }

      setOtpChallenge({
        challengeId: payload.challengeId,
        phone: payload.phone ?? targetPhone,
        expiresAt: payload.expiresAt ?? '',
        previewCode: payload.previewCode ?? '',
      });

      if (payload.notification) {
        setSmsMessages((prev) => [
          {
            id: payload.notification!.id,
            recipientPhone: payload.notification!.recipientPhone,
            template: payload.notification!.template,
            message: payload.notification!.message,
            createdAt: payload.notification!.createdAt,
            previewCode: payload.previewCode,
          },
          ...prev,
        ]);
      }

      return true;
    } catch {
      setFormError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে ওটিপি পাঠানো যায়নি।'
          : 'Network error while sending OTP. Your details are preserved.',
      );
      return false;
    } finally {
      setIsSendingOtp(false);
    }
  }

  async function handleStep2Submit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (!validateStep2()) {
      return;
    }

    if (hasOtpForCurrentPhone) {
      setStep(3);
      return;
    }

    const ok = await requestOtpForPhone(phone.trim());
    if (ok) {
      setStep(3);
    }
  }

  async function handleStep3Submit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors((prev) => ({ ...prev, otpCode: undefined }));

    if (!selectedSession) {
      setFormError(
        locale === 'bn'
          ? 'সেশন নির্বাচন করা হয়নি।'
          : 'Please select an available chamber session.',
      );
      return;
    }

    const trimmedOtp = otpCode.trim();
    if (!/^\d{4,6}$/.test(trimmedOtp)) {
      setFieldErrors((prev) => ({
        ...prev,
        otpCode:
          locale === 'bn'
            ? '৪ থেকে ৬ সংখ্যার সঠিক ওটিপি কোড দিন।'
            : 'Enter the 4 to 6 digit OTP verification code.',
      }));
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/v1/public/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: selectedSession.id,
          patientName: patientName.trim(),
          age: parsedAge,
          gender: gender || undefined,
          phone: phone.trim(),
          email: email.trim() || undefined,
          visitType,
          chiefComplaint: chiefComplaint.trim() || undefined,
          otpCode: trimmedOtp,
          idempotencyKey: idempotencyKeyRef.current,
          privacyConsent: true,
          guardianConsent: isMinor ? guardianConsent : undefined,
        }),
      });

      const payload = (await response.json()) as {
        appointment?: {
          serial: number;
          trackingToken?: string;
          visitType: VisitType;
          feeExpected: number;
        };
        session?: {
          date: string;
          startTime: string;
          endTime: string;
        };
        chamber?: {
          name: { en: string; bn: string };
          address: { en: string; bn: string };
        };
        token?: string;
        notification?: {
          id: string;
          recipientPhone: string;
          template: string;
          message: string;
          createdAt: string;
        };
        error?: { code?: string; message?: string };
      };

      if (!response.ok || !payload.appointment) {
        // Preserve every form value on error — NEVER clear inputs
        const message =
          payload.error?.message ??
          (locale === 'bn'
            ? 'বুকিং সম্পন্ন করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।'
            : 'Could not complete booking. Please review your code and try again.');

        if (payload.error?.code === 'INVALID_OTP') {
          setFieldErrors((prev) => ({ ...prev, otpCode: message }));
        } else {
          setFormError(message);
        }
        return;
      }

      const trackingToken =
        payload.appointment.trackingToken ?? payload.token ?? '';

      if (payload.notification) {
        setSmsMessages((prev) => [
          {
            id: payload.notification!.id,
            recipientPhone: payload.notification!.recipientPhone,
            template: payload.notification!.template,
            message: payload.notification!.message,
            createdAt: payload.notification!.createdAt,
          },
          ...prev,
        ]);
      }

      setConfirmedBooking({
        serial: payload.appointment.serial,
        trackingToken,
        visitType: payload.appointment.visitType,
        feeExpected: payload.appointment.feeExpected,
        patientName: patientName.trim(),
        chamberName: payload.chamber?.name ??
          selectedChamber?.name ?? { en: '', bn: '' },
        chamberAddress: payload.chamber?.address ??
          selectedChamber?.address ?? { en: '', bn: '' },
        sessionDate: payload.session?.date ?? selectedSession.date,
        startTime: payload.session?.startTime ?? selectedSession.startTime,
        endTime: payload.session?.endTime ?? selectedSession.endTime,
      });
    } catch {
      setFormError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যা হয়েছে। আপনার সব তথ্য সংরক্ষিত আছে — আবার চেষ্টা করুন।'
          : 'Network error. All entered details are preserved — please retry.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleResetForAnotherBooking() {
    setConfirmedBooking(null);
    setStep(1);
    setOtpCode('');
    setOtpChallenge(null);
    setFieldErrors({});
    setFormError(null);
    idempotencyKeyRef.current = createIdempotencyKey();
  }

  function getVisitFee(chamber: PublicChamber | null, type: VisitType): number {
    if (!chamber) return 0;
    if (type === 'follow_up') return chamber.fees.followUp;
    if (type === 'report') return chamber.fees.report;
    return chamber.fees.new;
  }

  const stepLabels = [
    {
      num: 1 as const,
      label: locale === 'bn' ? '১. চেম্বার ও সময়' : '1. Chamber & Slot',
    },
    {
      num: 2 as const,
      label: locale === 'bn' ? '২. রোগীর তথ্য' : '2. Patient Details',
    },
    {
      num: 3 as const,
      label: locale === 'bn' ? '৩. ওটিপি ও নিশ্চিত' : '3. OTP & Confirm',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {locale === 'bn'
              ? 'অনলাইন সিরিয়াল বুকিং'
              : 'Book Your Chamber Serial'}
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            {locale === 'bn'
              ? `${data.doctor.name.bn} — ৩টি সহজ ধাপে ৬০ সেকেন্ডের মধ্যে সিরিয়াল নিন।`
              : `${data.doctor.name.en} — Reserve your serial in 3 quick steps.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSmsDrawerOpen(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <MessageSquareText className="h-4 w-4 text-primary" aria-hidden={true} />
          <span>
            {locale === 'bn'
              ? `এসএমএস প্রিভিউ (${formatDigits(smsMessages.length, 'bn')})`
              : `SMS Preview (${smsMessages.length})`}
          </span>
        </button>
      </div>

      {/* Confirmation Ticket View */}
      {confirmedBooking ? (
        <section
          aria-labelledby="serial-confirmed-heading"
          className="space-y-6 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F5EE] text-[var(--success)]">
                <CheckCircle2 className="h-6 w-6" aria-hidden={true} />
              </span>
              <div>
                <h2
                  id="serial-confirmed-heading"
                  className="text-xl font-bold text-foreground"
                >
                  {locale === 'bn'
                    ? 'আপনার সিরিয়াল নিশ্চিত হয়েছে'
                    : 'Your Serial is Confirmed'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {locale === 'bn'
                    ? 'নিচের ট্র্যাকিং লিংকে লাইভ সিরিয়াল অবস্থা দেখতে পারবেন।'
                    : 'Use your live tracking link below to follow the chamber queue.'}
                </p>
              </div>
            </div>
            <span className="rounded-full border border-border bg-muted px-3 py-1 font-mono text-xs font-semibold text-primary">
              {confirmedBooking.trackingToken}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-muted p-5 text-center sm:text-left">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {locale === 'bn' ? 'আপনার সিরিয়াল নম্বর' : 'Your Serial Number'}
              </p>
              <p className="mt-1 font-mono text-4xl font-bold tabular-nums text-primary">
                #{formatDigits(confirmedBooking.serial, locale)}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {locale === 'bn'
                  ? `রোগী: ${confirmedBooking.patientName}`
                  : `Patient: ${confirmedBooking.patientName}`}
              </p>
            </div>

            <div className="space-y-2 rounded-2xl border border-border bg-background p-5 text-sm">
              <p className="font-bold text-foreground">
                {confirmedBooking.chamberName[locale]}
              </p>
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden={true} />
                <span>{confirmedBooking.chamberAddress[locale]}</span>
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium text-foreground">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                  <span>{formatDateLabel(confirmedBooking.sessionDate, locale)}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                  <span>
                    {formatTime12h(confirmedBooking.startTime, locale)} –{' '}
                    {formatTime12h(confirmedBooking.endTime, locale)}
                  </span>
                </span>
              </div>
              <p className="pt-1 text-xs text-muted-foreground">
                {locale === 'bn' ? 'পরামর্শ ফি (চেম্বারে প্রদেয়): ' : 'Consultation Fee (pay at chamber): '}
                <strong className="text-foreground">
                  {formatBdt(confirmedBooking.feeExpected, locale)}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Link
              href={`/booking/${confirmedBooking.trackingToken}`}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Ticket className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'লাইভ কিউ ট্র্যাক করুন' : 'Track Live Queue'}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setSmsDrawerOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <MessageSquareText className="h-4 w-4 text-primary" aria-hidden={true} />
              <span>
                {locale === 'bn'
                  ? 'কনফার্মেশন এসএমএস দেখুন'
                  : 'View Confirmation SMS'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleResetForAnotherBooking}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>
                {locale === 'bn' ? 'আরেকটি সিরিয়াল নিন' : 'Book Another Serial'}
              </span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Stepper Bar */}
          <ol
            aria-label={locale === 'bn' ? 'বুকিং ধাপসমূহ' : 'Booking steps'}
            className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-surface p-2"
          >
            {stepLabels.map((item) => {
              const isCurrent = step === item.num;
              const isDone = step > item.num;
              return (
                <li
                  key={item.num}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`flex min-h-[44px] items-center justify-center rounded-xl px-2 py-2 text-center text-xs font-semibold sm:text-sm ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground'
                      : isDone
                        ? 'bg-muted text-primary'
                        : 'bg-background text-muted-foreground'
                  }`}
                >
                  {item.label}
                </li>
              );
            })}
          </ol>

          {/* STEP 1: Chamber & Slot */}
          {step === 1 && (
            <section
              aria-labelledby="step-1-heading"
              className="space-y-6 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7"
            >
              <div className="space-y-1">
                <h2
                  id="step-1-heading"
                  className="text-lg font-bold text-foreground"
                >
                  {locale === 'bn'
                    ? 'চেম্বার ও তারিখ নির্বাচন করুন'
                    : 'Choose Chamber & Available Session'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {locale === 'bn'
                    ? 'শুধুমাত্র অনলাইন বুকিং চালু থাকা চেম্বারে সিরিয়াল নেওয়া যাবে।'
                    : 'Select a chamber with online booking enabled and pick an open date.'}
                </p>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {data.chambers.map((chamber) => {
                  const isInfoOnly = chamber.bookingMode === 'info_only';
                  const isSelected = chamber.id === selectedChamberId;
                  return (
                    <div
                      key={chamber.id}
                      className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                        isInfoOnly
                          ? 'border-border bg-background/70 opacity-85'
                          : isSelected
                            ? 'border-primary bg-muted/60 ring-2 ring-primary/20'
                            : 'border-border bg-surface hover:bg-muted/30'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isInfoOnly}
                        aria-pressed={!isInfoOnly ? isSelected : undefined}
                        onClick={() => handleSelectChamber(chamber)}
                        className="flex w-full flex-col items-start gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed"
                      >
                        <div className="flex w-full flex-wrap items-start justify-between gap-2">
                          <span className="text-sm font-bold text-foreground">
                            {chamber.name[locale]}
                          </span>
                          <BookingModeBadge mode={chamber.bookingMode} />
                        </div>
                        <span className="text-xs font-medium text-primary">
                          {chamber.area[locale]}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {chamber.address[locale]}
                        </span>
                        <span className="pt-1 text-xs font-semibold text-foreground">
                          {locale === 'bn' ? 'নতুন ভিজিট: ' : 'New Visit: '}
                          {formatBdt(chamber.fees.new, locale)}
                        </span>
                      </button>

                      {isInfoOnly && (
                        <div className="space-y-1.5 border-t border-border pt-2.5 text-xs">
                          <p className="font-medium text-muted-foreground">
                            {locale === 'bn'
                              ? 'অনলাইন বুকিং বন্ধ — সরাসরি কল করুন:'
                              : 'Online booking unavailable — call chamber desk:'}
                          </p>
                          <a
                            href={`tel:${chamber.contactPhone}`}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 font-semibold text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                            <span>{chamber.contactPhone}</span>
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {selectedChamber && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-foreground">
                      {locale === 'bn'
                        ? `${selectedChamber.name.bn} — খোলা সেশন`
                        : `${selectedChamber.name.en} — Open Sessions`}
                    </h3>
                    <span className="text-xs text-muted-foreground">
                      {locale === 'bn'
                        ? `ফলো-আপ: ${formatBdt(selectedChamber.fees.followUp, 'bn')} · রিপোর্ট: ${formatBdt(selectedChamber.fees.report, 'bn')}`
                        : `Follow-up: ${formatBdt(selectedChamber.fees.followUp, 'en')} · Report: ${formatBdt(selectedChamber.fees.report, 'en')}`}
                    </span>
                  </div>

                  {chamberSessions.length === 0 ? (
                    <p className="rounded-xl border border-border bg-background p-4 text-sm text-muted-foreground">
                      {locale === 'bn'
                        ? 'এই চেম্বারে এই মুহূর্তে কোনো অনলাইন স্লট খালি নেই।'
                        : 'No online slots are currently available for this chamber.'}
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {chamberSessions.slice(0, 9).map((session) => {
                        const onlineRemaining = Math.max(
                          0,
                          session.onlineCapacity - session.onlineBooked,
                        );
                        const isPicked = session.id === selectedSessionId;
                        return (
                          <button
                            key={session.id}
                            type="button"
                            aria-pressed={isPicked}
                            onClick={() => handleSelectSession(session.id)}
                            className={`flex min-h-[44px] flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                              isPicked
                                ? 'border-primary bg-muted ring-2 ring-primary/20'
                                : 'border-border bg-background hover:bg-muted/50'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
                              <CalendarCheck
                                className="h-4 w-4 text-primary"
                                aria-hidden={true}
                              />
                              <span>{formatDateLabel(session.date, locale)}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                              <span>
                                {formatTime12h(session.startTime, locale)} –{' '}
                                {formatTime12h(session.endTime, locale)}
                              </span>
                            </span>
                            <span className="text-xs font-semibold text-primary">
                              {locale === 'bn'
                                ? `অনলাইন স্লট বাকি: ${formatDigits(onlineRemaining, 'bn')}`
                                : `Online slots left: ${onlineRemaining}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end border-t border-border pt-4">
                <button
                  type="button"
                  disabled={!selectedSession}
                  onClick={() => {
                    setFormError(null);
                    setStep(2);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>
                    {locale === 'bn'
                      ? 'রোগীর তথ্যে যান'
                      : 'Continue to Patient Details'}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
                </button>
              </div>
            </section>
          )}

          {/* STEP 2: Patient Info */}
          {step === 2 && (
            <form
              onSubmit={handleStep2Submit}
              noValidate
              className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-lg font-bold text-foreground">
                    {locale === 'bn'
                      ? 'রোগীর তথ্য দিন'
                      : 'Enter Patient Details'}
                  </h2>
                  {selectedChamber && selectedSession && (
                    <p className="text-xs text-muted-foreground">
                      {selectedChamber.name[locale]} ·{' '}
                      {formatDateLabel(selectedSession.date, locale)} ·{' '}
                      {formatTime12h(selectedSession.startTime, locale)}
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-primary">
                  <UserRound className="h-3.5 w-3.5" aria-hidden={true} />
                  <span>
                    {locale === 'bn' ? 'ধাপ ২ / ৩' : 'Step 2 of 3'}
                  </span>
                </span>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#B3261E]/35 bg-[#FDECEC] px-4 py-3 text-sm text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="booking-patient-name"
                    className="block text-sm font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'রোগীর পূর্ণ নাম' : 'Patient Full Name'}
                  </label>
                  <input
                    id="booking-patient-name"
                    type="text"
                    required
                    value={patientName}
                    onChange={(e) => {
                      setPatientName(e.target.value);
                      if (fieldErrors.patientName) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          patientName: undefined,
                        }));
                      }
                    }}
                    placeholder={
                      locale === 'bn' ? 'যেমন: তানভীর আহমেদ' : 'e.g., Tanvir Ahmed'
                    }
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                  {fieldErrors.patientName && (
                    <p role="alert" className="text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.patientName}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="booking-age"
                    className="block text-sm font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'বয়স (বছর)' : 'Age (Years)'}
                  </label>
                  <input
                    id="booking-age"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={120}
                    required
                    value={age}
                    onChange={(e) => {
                      setAge(e.target.value);
                      if (fieldErrors.age) {
                        setFieldErrors((prev) => ({ ...prev, age: undefined }));
                      }
                    }}
                    placeholder={locale === 'bn' ? 'যেমন: ৩২' : 'e.g., 32'}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                  {fieldErrors.age && (
                    <p role="alert" className="text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.age}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="booking-gender"
                    className="block text-sm font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'লিঙ্গ (ঐচ্ছিক)' : 'Gender (Optional)'}
                  </label>
                  <select
                    id="booking-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender | '')}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <option value="">
                      {locale === 'bn' ? 'নির্বাচন করুন' : 'Prefer not to say'}
                    </option>
                    <option value="male">
                      {locale === 'bn' ? 'পুরুষ' : 'Male'}
                    </option>
                    <option value="female">
                      {locale === 'bn' ? 'নারী' : 'Female'}
                    </option>
                    <option value="other">
                      {locale === 'bn' ? 'অন্যান্য' : 'Other'}
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="booking-phone"
                    className="block text-sm font-semibold text-foreground"
                  >
                    {locale === 'bn'
                      ? 'মোবাইল নম্বর (ওটিপি পাঠানো হবে)'
                      : 'Mobile Number (OTP will be sent)'}
                  </label>
                  <input
                    id="booking-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (fieldErrors.phone) {
                        setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                      }
                    }}
                    placeholder="017XXXXXXXX"
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                  {fieldErrors.phone && (
                    <p role="alert" className="text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="booking-email"
                    className="block text-sm font-semibold text-foreground"
                  >
                    {locale === 'bn'
                      ? 'ইমেইল ঠিকানা (ঐচ্ছিক)'
                      : 'Email Address (Optional)'}
                  </label>
                  <input
                    id="booking-email"
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    placeholder="patient@example.com"
                    className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                  <p className="text-xs text-muted-foreground">
                    {locale === 'bn'
                      ? 'ঐচ্ছিক — বুকিং রসিদ, সময় পরিবর্তন ও বাতিলকরণের নোটিশ পেতে।'
                      : 'Optional — for booking receipt & delay alerts.'}
                  </p>
                  {fieldErrors.email && (
                    <p role="alert" className="text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <span className="block text-sm font-semibold text-foreground">
                    {locale === 'bn' ? 'ভিজিটের ধরন' : 'Visit Type'}
                  </span>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(
                      [
                        {
                          value: 'new' as const,
                          labelEn: 'New Consultation',
                          labelBn: 'নতুন পরামর্শ',
                        },
                        {
                          value: 'follow_up' as const,
                          labelEn: 'Follow-up',
                          labelBn: 'ফলো-আপ',
                        },
                        {
                          value: 'report' as const,
                          labelEn: 'Report Showing',
                          labelBn: 'রিপোর্ট দেখানো',
                        },
                      ] as const
                    ).map((option) => {
                      const active = visitType === option.value;
                      const fee = getVisitFee(selectedChamber, option.value);
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setVisitType(option.value)}
                          className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                            active
                              ? 'border-primary bg-muted ring-2 ring-primary/20'
                              : 'border-border bg-background hover:bg-muted/40'
                          }`}
                        >
                          <span className="text-xs font-bold text-foreground">
                            {locale === 'bn' ? option.labelBn : option.labelEn}
                          </span>
                          <span className="text-xs font-medium text-primary">
                            {formatBdt(fee, locale)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="booking-complaint"
                    className="block text-sm font-semibold text-foreground"
                  >
                    {locale === 'bn'
                      ? 'মূল সমস্যা / লক্ষণ (ঐচ্ছিক)'
                      : 'Chief Complaint / Reason (Optional)'}
                  </label>
                  <textarea
                    id="booking-complaint"
                    rows={2}
                    maxLength={500}
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    placeholder={
                      locale === 'bn'
                        ? 'যেমন: ৩ দিন ধরে জ্বর বা প্রেশার চেকআপ'
                        : 'e.g., Blood pressure checkup or chest discomfort'
                    }
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>
              </div>

              {/* Privacy & Under-18 Guardian Consent */}
              <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
                <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={privacyConsent}
                    onChange={(e) => {
                      setPrivacyConsent(e.target.checked);
                      if (fieldErrors.privacyConsent) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          privacyConsent: undefined,
                        }));
                      }
                    }}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]"
                  />
                  <span>
                    {locale === 'bn' ? (
                      <>
                        আমি{' '}
                        <Link
                          href="/privacy"
                          className="font-semibold text-primary underline underline-offset-2"
                        >
                          গোপনীয়তা নীতি (Privacy Notice)
                        </Link>{' '}
                        পড়েছি এবং সিরিয়াল নিবন্ধনের জন্য তথ্য ব্যবহারে সম্মতি দিচ্ছি।
                      </>
                    ) : (
                      <>
                        I have read the{' '}
                        <Link
                          href="/privacy"
                          className="font-semibold text-primary underline underline-offset-2"
                        >
                          Privacy Notice
                        </Link>{' '}
                        and consent to chamber serial registration.
                      </>
                    )}
                  </span>
                </label>
                {fieldErrors.privacyConsent && (
                  <p role="alert" className="text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.privacyConsent}
                  </p>
                )}

                {isMinor && (
                  <div className="space-y-1.5 border-t border-border pt-3">
                    <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={guardianConsent}
                        onChange={(e) => {
                          setGuardianConsent(e.target.checked);
                          if (fieldErrors.guardianConsent) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              guardianConsent: undefined,
                            }));
                          }
                        }}
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]"
                      />
                      <span>
                        {locale === 'bn'
                          ? '১৮ বছরের কম বয়সী রোগীর জন্য অভিভাবকের সম্মতি (Guardian consent) নিশ্চিত করছি।'
                          : 'Parent/guardian consent confirmed for minor patient under 18.'}
                      </span>
                    </label>
                    {fieldErrors.guardianConsent && (
                      <p role="alert" className="text-xs font-medium text-[var(--danger)]">
                        {fieldErrors.guardianConsent}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setStep(1);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>{locale === 'bn' ? 'পেছনে' : 'Back'}</span>
                </button>

                <button
                  type="submit"
                  disabled={isSendingOtp}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {isSendingOtp
                      ? locale === 'bn'
                        ? 'ওটিপি পাঠানো হচ্ছে...'
                        : 'Sending OTP...'
                      : hasOtpForCurrentPhone
                        ? locale === 'bn'
                          ? 'ওটিপি যাচাইয়ে যান'
                          : 'Continue to OTP Verification'
                        : locale === 'bn'
                          ? 'ওটিপি পাঠান ও এগোন'
                          : 'Send OTP & Continue'}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: OTP & Confirm */}
          {step === 3 && (
            <form
              onSubmit={handleStep3Submit}
              noValidate
              className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-lg font-bold text-foreground">
                    {locale === 'bn'
                      ? 'ওটিপি যাচাই ও সিরিয়াল নিশ্চিত করুন'
                      : 'Verify OTP & Confirm Serial'}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {locale === 'bn'
                      ? `${phone.trim()} নম্বরে পাঠানো ৪ সংখ্যার কোড দিন।`
                      : `Enter the verification code sent to ${phone.trim()}.`}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden={true} />
                  <span>
                    {locale === 'bn' ? 'ধাপ ৩ / ৩' : 'Step 3 of 3'}
                  </span>
                </span>
              </div>

              {/* Concise Summary */}
              {selectedChamber && selectedSession && (
                <div className="grid gap-2 rounded-2xl border border-border bg-muted p-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground">
                      {locale === 'bn' ? 'চেম্বার ও সময়' : 'Chamber & Slot'}
                    </p>
                    <p className="mt-0.5 font-bold text-foreground">
                      {selectedChamber.name[locale]}
                    </p>
                    <p className="text-foreground">
                      {formatDateLabel(selectedSession.date, locale)} ·{' '}
                      {formatTime12h(selectedSession.startTime, locale)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">
                      {locale === 'bn' ? 'রোগী ও ভিজিট ফি' : 'Patient & Fee'}
                    </p>
                    <p className="mt-0.5 font-bold text-foreground">
                      {patientName.trim()} ({formatDigits(parsedAge, locale)})
                    </p>
                    <p className="font-mono text-foreground">
                      {phone.trim()} ·{' '}
                      {formatBdt(getVisitFee(selectedChamber, visitType), locale)}
                    </p>
                  </div>
                </div>
              )}

              {/* Simulated SMS Drawer Prompt */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-4 py-3 text-xs">
                <span className="text-muted-foreground">
                  {locale === 'bn'
                    ? 'ডেমো ওটিপি কোড দেখতে এসএমএস প্রিভিউ খুলুন।'
                    : 'Open Simulated SMS Preview to inspect your demo OTP code.'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSmsDrawerOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-muted px-3.5 py-2 font-semibold text-primary transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden={true} />
                    <span>
                      {locale === 'bn' ? 'এসএমএস প্রিভিউ দেখুন' : 'View Demo SMS'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isSendingOtp}
                    onClick={() => requestOtpForPhone(phone.trim())}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                  >
                    <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                    <span>
                      {locale === 'bn' ? 'আবার পাঠান' : 'Resend OTP'}
                    </span>
                  </button>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#B3261E]/35 bg-[#FDECEC] px-4 py-3 text-sm text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="booking-otp-code"
                  className="flex items-center gap-1.5 text-sm font-semibold text-foreground"
                >
                  <KeyRound className="h-4 w-4 text-primary" aria-hidden={true} />
                  <span>
                    {locale === 'bn'
                      ? 'ওটিপি যাচাইকরণ কোড'
                      : 'OTP Verification Code'}
                  </span>
                </label>
                <input
                  id="booking-otp-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value);
                    if (fieldErrors.otpCode) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        otpCode: undefined,
                      }));
                    }
                  }}
                  placeholder={locale === 'bn' ? '৪ সংখ্যার কোড' : '4-digit code'}
                  className="min-h-[44px] w-full max-w-xs rounded-xl border border-border bg-background px-4 py-2 font-mono text-lg tracking-widest text-foreground placeholder:text-sm placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
                {fieldErrors.otpCode && (
                  <p role="alert" className="text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.otpCode}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setStep(2);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>{locale === 'bn' ? 'পেছনে' : 'Back'}</span>
                </button>

                {/* Single Coral --action CTA on /book */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-6 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>
                    {isSubmitting
                      ? locale === 'bn'
                        ? 'নিশ্চিত করা হচ্ছে...'
                        : 'Confirming...'
                      : locale === 'bn'
                        ? 'নিশ্চিত করুন ও সিরিয়াল নিন'
                        : 'Confirm & Get My Serial'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </>
      )}

      <SmsPreviewDrawer
        open={smsDrawerOpen}
        onClose={() => setSmsDrawerOpen(false)}
        messages={smsMessages}
        onUseOtpCode={(code) => {
          setOtpCode(code);
          setFieldErrors((prev) => ({ ...prev, otpCode: undefined }));
        }}
      />
    </div>
  );
}

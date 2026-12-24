'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Banknote,
  Bell,
  Building2,
  CalendarX2,
  Check,
  CheckCircle2,
  Clock,
  ClockAlert,
  FastForward,
  Info,
  Loader2,
  Lock,
  MessageSquareText,
  QrCode,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Stethoscope,
  UserCheck,
  UserPlus,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  BookingSource,
  DoorRequest,
  Notification,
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
import { EndSessionModal } from './end-session-modal';
import type { TodayWorkspaceData } from './types';
import { WalkInModal } from './walk-in-modal';

type QueueFilter = 'all' | 'waiting' | 'skipped' | 'done';

export interface TodayQueueBoardProps {
  initialWorkspace: TodayWorkspaceData;
  actor: Actor;
  selectedChamberId?: string | null;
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

function getVisitTypeLabel(visitType: VisitType, locale: 'en' | 'bn'): string {
  const labels: Record<VisitType, { en: string; bn: string }> = {
    new: { en: 'New', bn: 'নতুন' },
    follow_up: { en: 'Follow-up', bn: 'ফলো-আপ' },
    report: { en: 'Report', bn: 'রিপোর্ট' },
  };
  return labels[visitType][locale];
}

function getNotificationTemplateLabel(
  template: string,
  locale: 'en' | 'bn',
): string {
  const labels: Record<string, { en: string; bn: string }> = {
    same_day_reminder: {
      en: 'Same-Day Reminder',
      bn: 'আজকের রিমাইন্ডার',
    },
    follow_up_reminder: {
      en: 'Follow-Up Reminder',
      bn: 'ফলো-আপ রিমাইন্ডার',
    },
    door_qr_approved: {
      en: 'Door QR Approved',
      bn: 'ডোর কিউআর অনুমোদিত',
    },
    booking_confirmed: {
      en: 'Booking Confirmed',
      bn: 'বুকিং নিশ্চিত',
    },
    booking_cancelled: {
      en: 'Booking Cancelled',
      bn: 'বুকিং বাতিল',
    },
    session_delayed: {
      en: 'Delay Notice',
      bn: 'বিলম্ব বিজ্ঞপ্তি',
    },
    session_cancelled: {
      en: 'Session Cancelled',
      bn: 'সেশন বাতিল',
    },
    otp_verification: {
      en: 'OTP Code',
      bn: 'ওটিপি কোড',
    },
  };
  return labels[template]?.[locale] ?? template;
}

/**
 * Low-glare Assistant & Doctor Today Queue Workhouse with live SSE updates,
 * single Coral Next CTA, arrival/skip/urgent/undo/delay/cancel controls,
 * walk-in registration, fee collection, and end-of-day settlement.
 */
export function TodayQueueBoard({
  initialWorkspace,
  actor: _actor,
  selectedChamberId,
}: TodayQueueBoardProps) {
  const { locale } = useI18n();
  const [workspace, setWorkspace] =
    useState<TodayWorkspaceData>(initialWorkspace);

  useEffect(() => {
    setWorkspace(initialWorkspace);
  }, [initialWorkspace]);

  const [sseConnected, setSseConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [boardNotice, setBoardNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<QueueFilter>('all');

  // Confirmation state for 409 NO_ARRIVED_PATIENTS
  const [confirmCallBooked, setConfirmCallBooked] = useState<{
    message: string;
    bookedCount?: number;
    nextBookedSerial?: number;
  } | null>(null);

  // Modals
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [endSessionOpen, setEndSessionOpen] = useState(false);

  const [delayModalOpen, setDelayModalOpen] = useState(false);
  const [delayMinutesInput, setDelayMinutesInput] = useState('15');
  const [delayError, setDelayError] = useState<string | null>(null);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelMessageInput, setCancelMessageInput] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [priorityTarget, setPriorityTarget] = useState<Appointment | null>(
    null,
  );
  const [priorityReasonInput, setPriorityReasonInput] = useState('');
  const [priorityError, setPriorityError] = useState<string | null>(null);

  const [paymentTarget, setPaymentTarget] = useState<Appointment | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [paymentVisitType, setPaymentVisitType] = useState<VisitType>('new');
  const [paymentDiscountInput, setPaymentDiscountInput] = useState('0');
  const [paymentDiscountReason, setPaymentDiscountReason] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Door QR approval & Reminders / SMS Outbox drawer state
  const [doorBusyId, setDoorBusyId] = useState<string | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [remindersLoading, setRemindersLoading] = useState(false);
  const [remindersProcessing, setRemindersProcessing] = useState(false);
  const [remindersOutbox, setRemindersOutbox] = useState<Notification[]>([]);
  const [remindersSummary, setRemindersSummary] = useState({
    total: 0,
    sameDayReminders: 0,
    followUpReminders: 0,
  });
  const [remindersBanner, setRemindersBanner] = useState<string | null>(null);
  const [remindersError, setRemindersError] = useState<string | null>(null);

  const pendingDoorRequests: DoorRequest[] =
    workspace.pendingDoorRequests ?? [];

  const activeSession = workspace.activeSession;
  const activeChamber =
    workspace.activeChamber ??
    (selectedChamberId
      ? workspace.chambers.find((c) => c.id === selectedChamberId)
      : undefined) ??
    workspace.chambers[0] ??
    null;
  const isSessionLocked =
    !activeSession ||
    activeSession.status === 'ended' ||
    activeSession.status === 'cancelled';

  const refreshWorkspace = useCallback(
    async (chamberIdOverride?: string) => {
      const targetChamberId = chamberIdOverride ?? activeChamber?.id;
      setRefreshing(true);
      try {
        const qs = targetChamberId
          ? `?chamberId=${encodeURIComponent(targetChamberId)}`
          : '';
        const res = await fetch(`/api/v1/panel/sessions/today${qs}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const nextData = (await res.json()) as TodayWorkspaceData;
          setWorkspace(nextData);
        }
      } catch {
        // Keep current view if transient refresh fails
      } finally {
        setRefreshing(false);
      }
    },
    [activeChamber?.id],
  );

  // Live SSE subscription scoped to active chamber
  useEffect(() => {
    if (typeof EventSource === 'undefined' || !activeChamber?.id) {
      return;
    }

    const url = `/api/v1/events/stream?chamberId=${encodeURIComponent(activeChamber.id)}`;
    const source = new EventSource(url);

    const handleEvent = () => {
      void refreshWorkspace(activeChamber.id);
    };

    source.addEventListener('connected', () => setSseConnected(true));
    source.addEventListener('booking.created', handleEvent);
    source.addEventListener('booking.cancelled', handleEvent);
    source.addEventListener('queue.updated', handleEvent);
    source.addEventListener('session.updated', handleEvent);
    source.addEventListener('session.delayed', handleEvent);
    source.addEventListener('session.cancelled', handleEvent);
    source.addEventListener('session.ended', handleEvent);

    source.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      source.close();
      setSseConnected(false);
    };
  }, [activeChamber?.id, refreshWorkspace]);

  const inConsultationApt = useMemo(
    () =>
      workspace.appointments.find((a) => a.status === 'in_consultation') ??
      null,
    [workspace.appointments],
  );

  const counts = useMemo(() => {
    let arrived = 0;
    let booked = 0;
    let skipped = 0;
    let done = 0;
    for (const apt of workspace.appointments) {
      if (apt.status === 'arrived') arrived += 1;
      else if (apt.status === 'booked') booked += 1;
      else if (apt.status === 'skipped') skipped += 1;
      else if (apt.status === 'done') done += 1;
    }
    return { arrived, booked, skipped, done };
  }, [workspace.appointments]);

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.appointments.filter((apt) => {
      if (statusFilter === 'waiting') {
        if (apt.status !== 'booked' && apt.status !== 'arrived') return false;
      } else if (statusFilter === 'skipped') {
        if (apt.status !== 'skipped') return false;
      } else if (statusFilter === 'done') {
        if (apt.status !== 'done') return false;
      }

      if (!q) return true;
      return (
        String(apt.serial).includes(q) ||
        apt.patientSnapshot.name.toLowerCase().includes(q) ||
        apt.patientSnapshot.phone.toLowerCase().includes(q)
      );
    });
  }, [workspace.appointments, searchQuery, statusFilter]);

  async function handleNext(callBookedAnyway = false) {
    if (!activeSession || isSessionLocked) return;
    setActionBusy(true);
    setBoardError(null);
    setBoardNotice(null);

    try {
      const res = await fetch(
        `/api/v1/panel/sessions/${activeSession.id}/next`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callBookedAnyway }),
        },
      );

      const data = (await res.json()) as {
        called?: Appointment | null;
        completed?: Appointment | null;
        error?: {
          code?: string;
          message?: string;
          details?: { bookedCount?: number; nextBookedSerial?: number };
        };
      };

      if (!res.ok) {
        if (res.status === 409 && data.error?.code === 'NO_ARRIVED_PATIENTS') {
          setConfirmCallBooked({
            message:
              data.error.message ??
              (locale === 'bn'
                ? 'কোনো উপস্থিত রোগী অপেক্ষায় নেই। বুক করা রোগী ডাকবেন?'
                : 'No arrived patients are waiting. Confirm to call a booked patient instead.'),
            bookedCount: data.error.details?.bookedCount,
            nextBookedSerial: data.error.details?.nextBookedSerial,
          });
          return;
        }

        setBoardError(
          data.error?.message ??
            (locale === 'bn'
              ? 'পরবর্তী রোগী ডাকা যায়নি।'
              : 'Could not advance queue.'),
        );
        return;
      }

      setConfirmCallBooked(null);
      if (data.called) {
        setBoardNotice(
          locale === 'bn'
            ? `সিরিয়াল #${formatDigits(data.called.serial, 'bn')} (${data.called.patientSnapshot.name}) ডাকা হয়েছে।`
            : `Called serial #${data.called.serial} (${data.called.patientSnapshot.name}).`,
        );
      } else if (data.completed) {
        setBoardNotice(
          locale === 'bn'
            ? `সিরিয়াল #${formatDigits(data.completed.serial, 'bn')} সম্পন্ন হিসেবে চিহ্নিত হয়েছে।`
            : `Serial #${data.completed.serial} marked done.`,
        );
      }
      await refreshWorkspace();
    } catch {
      setBoardError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে কিউ আপডেট করা যায়নি।'
          : 'Network error while advancing queue.',
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleUndo() {
    if (!activeSession || isSessionLocked) return;
    setActionBusy(true);
    setBoardError(null);
    setBoardNotice(null);

    try {
      const res = await fetch(
        `/api/v1/panel/sessions/${activeSession.id}/undo`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        },
      );
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setBoardError(
          data.error?.message ??
            (locale === 'bn' ? 'পূর্বাবস্থায় ফেরানো যায়নি।' : 'Undo failed.'),
        );
        return;
      }
      setBoardNotice(
        locale === 'bn'
          ? 'সর্বশেষ কিউ পরিবর্তন পূর্বাবস্থায় ফেরানো হয়েছে।'
          : 'Last queue action has been undone.',
      );
      await refreshWorkspace();
    } catch {
      setBoardError(
        locale === 'bn' ? 'নেটওয়ার্ক ত্রুটি।' : 'Network error during undo.',
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAppointmentTransition(
    appointmentId: string,
    payload:
      | { action: 'skip' }
      | { status: AppointmentStatus },
  ) {
    setActionBusy(true);
    setBoardError(null);
    setBoardNotice(null);
    try {
      const res = await fetch(`/api/v1/panel/appointments/${appointmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setBoardError(
          data.error?.message ??
            (locale === 'bn'
              ? 'অবস্থা পরিবর্তন করা যায়নি।'
              : 'Could not update appointment.'),
        );
        return;
      }
      await refreshWorkspace();
    } catch {
      setBoardError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে আপডেট ব্যর্থ হয়েছে।'
          : 'Network error while updating appointment.',
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSubmitPriority(e: FormEvent) {
    e.preventDefault();
    if (!priorityTarget) return;
    const trimmed = priorityReasonInput.trim();
    if (trimmed.length < 2) {
      setPriorityError(
        locale === 'bn'
          ? 'কমপক্ষে ২ অক্ষরের জরুরি কারণ লিখুন।'
          : 'Please enter a priority reason (at least 2 characters).',
      );
      return;
    }

    setActionBusy(true);
    setPriorityError(null);
    try {
      const res = await fetch(
        `/api/v1/panel/appointments/${priorityTarget.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'priority', reason: trimmed }),
        },
      );
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setPriorityError(
          data.error?.message ??
            (locale === 'bn'
              ? 'জরুরি অগ্রাধিকার সংরক্ষণ করা যায়নি।'
              : 'Could not set priority.'),
        );
        return;
      }
      setPriorityTarget(null);
      setPriorityReasonInput('');
      await refreshWorkspace();
    } catch {
      setPriorityError(
        locale === 'bn' ? 'নেটওয়ার্ক ত্রুটি।' : 'Network error.',
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSubmitDelay(e: FormEvent) {
    e.preventDefault();
    if (!activeSession) return;
    const parsed = Number.parseInt(delayMinutesInput, 10);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 360) {
      setDelayError(
        locale === 'bn'
          ? '০ থেকে ৩৬০ মিনিটের মধ্যে সংখ্যা দিন।'
          : 'Delay must be between 0 and 360 minutes.',
      );
      return;
    }

    setActionBusy(true);
    setDelayError(null);
    try {
      const res = await fetch(
        `/api/v1/panel/sessions/${activeSession.id}/delay`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ delayMinutes: parsed }),
        },
      );
      const data = (await res.json()) as {
        notifiedCount?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        setDelayError(
          data.error?.message ??
            (locale === 'bn' ? 'বিলম্ব আপডেট ব্যর্থ।' : 'Could not set delay.'),
        );
        return;
      }
      setDelayModalOpen(false);
      setBoardNotice(
        locale === 'bn'
          ? `সেশন ${formatDigits(parsed, 'bn')} মিনিট বিলম্বিত করা হয়েছে।`
          : `Session delay updated to ${parsed} min (${data.notifiedCount ?? 0} SMS queued).`,
      );
      await refreshWorkspace();
    } catch {
      setDelayError(locale === 'bn' ? 'নেটওয়ার্ক ত্রুটি।' : 'Network error.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSubmitCancelSession(e: FormEvent) {
    e.preventDefault();
    if (!activeSession) return;
    setActionBusy(true);
    setCancelError(null);
    try {
      const res = await fetch(
        `/api/v1/panel/sessions/${activeSession.id}/cancel`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: cancelMessageInput.trim() }),
        },
      );
      const data = (await res.json()) as {
        cancelledCount?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        setCancelError(
          data.error?.message ??
            (locale === 'bn'
              ? 'সেশন বাতিল করা যায়নি।'
              : 'Could not cancel session.'),
        );
        return;
      }
      setCancelModalOpen(false);
      setCancelMessageInput('');
      setBoardNotice(
        locale === 'bn'
          ? `সেশন বাতিল করা হয়েছে (${formatDigits(data.cancelledCount ?? 0, 'bn')}টি সিরিয়াল)।`
          : `Session cancelled (${data.cancelledCount ?? 0} appointment(s) notified).`,
      );
      await refreshWorkspace();
    } catch {
      setCancelError(locale === 'bn' ? 'নেটওয়ার্ক ত্রুটি।' : 'Network error.');
    } finally {
      setActionBusy(false);
    }
  }

  function openPaymentModal(apt: Appointment) {
    const remaining = Math.max(0, apt.feeExpected - apt.feePaid);
    setPaymentTarget(apt);
    setPaymentVisitType(apt.visitType);
    setPaymentAmountInput(String(remaining));
    setPaymentDiscountInput('0');
    setPaymentDiscountReason('');
    setPaymentError(null);
  }

  async function handleSubmitPayment(e: FormEvent) {
    e.preventDefault();
    if (!paymentTarget) return;

    const amount = Number(paymentAmountInput);
    const discountAmount = Number(paymentDiscountInput || '0');
    if (!Number.isFinite(amount) || amount < 0) {
      setPaymentError(
        locale === 'bn'
          ? 'সঠিক ফি পরিমাণ লিখুন।'
          : 'Enter a valid payment amount (0 or greater).',
      );
      return;
    }
    if (!Number.isFinite(discountAmount) || discountAmount < 0) {
      setPaymentError(
        locale === 'bn'
          ? 'সঠিক ছাড়ের পরিমাণ লিখুন।'
          : 'Enter a valid discount amount (0 or greater).',
      );
      return;
    }

    setActionBusy(true);
    setPaymentError(null);
    try {
      const res = await fetch('/api/v1/panel/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointmentId: paymentTarget.id,
          amount,
          visitType: paymentVisitType,
          discountAmount,
          ...(paymentDiscountReason.trim()
            ? { discountReason: paymentDiscountReason.trim() }
            : {}),
        }),
      });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setPaymentError(
          data.error?.message ??
            (locale === 'bn'
              ? 'পেমেন্ট সংরক্ষণ করা যায়নি।'
              : 'Could not record payment.'),
        );
        return;
      }
      setPaymentTarget(null);
      setBoardNotice(
        locale === 'bn'
          ? `সিরিয়াল #${formatDigits(paymentTarget.serial, 'bn')}-এর ফি সংরক্ষিত হয়েছে।`
          : `Payment recorded for serial #${paymentTarget.serial}.`,
      );
      await refreshWorkspace();
    } catch {
      setPaymentError(
        locale === 'bn' ? 'নেটওয়ার্ক ত্রুটি।' : 'Network error.',
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDoorRequestReview(
    doorRequest: DoorRequest,
    action: 'approve' | 'reject',
  ) {
    setDoorBusyId(doorRequest.id);
    setBoardError(null);
    setBoardNotice(null);

    try {
      const res = await fetch(`/api/v1/panel/door-requests/${doorRequest.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        appointment?: Appointment;
        error?: { message?: string };
      };
      if (!res.ok) {
        setBoardError(
          data.error?.message ??
            (locale === 'bn'
              ? 'ডোর কিউআর অনুরোধ হালনাগাদ করা যায়নি।'
              : 'Could not update door QR request.'),
        );
        return;
      }

      if (action === 'approve' && data.appointment) {
        setBoardNotice(
          locale === 'bn'
            ? `${doorRequest.patientName}-এর ডোর কিউআর অনুরোধ অনুমোদিত হয়েছে (সিরিয়াল #${formatDigits(data.appointment.serial, 'bn')})।`
            : `Approved ${doorRequest.patientName} from Door QR — assigned serial #${data.appointment.serial}.`,
        );
      } else {
        setBoardNotice(
          locale === 'bn'
            ? `${doorRequest.patientName}-এর ডোর কিউআর অনুরোধ বাতিল করা হয়েছে।`
            : `Rejected Door QR request for ${doorRequest.patientName}.`,
        );
      }
      await refreshWorkspace();
    } catch {
      setBoardError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটি হয়েছে।'
          : 'Network error while reviewing Door QR request.',
      );
    } finally {
      setDoorBusyId(null);
    }
  }

  async function loadRemindersOutbox() {
    setRemindersLoading(true);
    setRemindersError(null);
    try {
      const res = await fetch('/api/v1/panel/reminders?limit=50', {
        cache: 'no-store',
      });
      const data = (await res.json()) as {
        notifications?: Notification[];
        summary?: {
          total: number;
          sameDayReminders: number;
          followUpReminders: number;
        };
        error?: { message?: string };
      };
      if (!res.ok) {
        setRemindersError(
          data.error?.message ??
            (locale === 'bn'
              ? 'এসএমএস লগ লোড করা যায়নি।'
              : 'Could not load SMS outbox.'),
        );
        return;
      }
      setRemindersOutbox(data.notifications ?? []);
      if (data.summary) {
        setRemindersSummary(data.summary);
      }
    } catch {
      setRemindersError(
        locale === 'bn'
          ? 'নেটওয়ার্ক সমস্যার কারণে এসএমএস লগ লোড হয়নি।'
          : 'Network error while loading SMS outbox.',
      );
    } finally {
      setRemindersLoading(false);
    }
  }

  function handleOpenRemindersDrawer() {
    setRemindersOpen(true);
    setRemindersBanner(null);
    void loadRemindersOutbox();
  }

  async function handleProcessDueReminders() {
    setRemindersProcessing(true);
    setRemindersError(null);
    setRemindersBanner(null);

    try {
      const res = await fetch('/api/v1/panel/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'process_due' }),
      });
      const data = (await res.json()) as {
        sameDayQueued?: number;
        followUpQueued?: number;
        totalQueued?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        setRemindersError(
          data.error?.message ??
            (locale === 'bn'
              ? 'রিমাইন্ডার প্রক্রিয়াকরণ ব্যর্থ হয়েছে।'
              : 'Could not process due reminders.'),
        );
        return;
      }

      const sameDay = data.sameDayQueued ?? 0;
      const followUp = data.followUpQueued ?? 0;
      const total = data.totalQueued ?? 0;
      setRemindersBanner(
        total === 0
          ? locale === 'bn'
            ? 'সব রিমাইন্ডার ইতোমধ্যে পাঠানো হয়েছে (০টি নতুন)।'
            : 'All due reminders are already queued (0 duplicates created).'
          : locale === 'bn'
            ? `${formatDigits(total, 'bn')}টি রিমাইন্ডার কিউ হয়েছে (আজকের ${formatDigits(sameDay, 'bn')}, ফলো-আপ ${formatDigits(followUp, 'bn')})।`
            : `Queued ${total} reminder(s) (${sameDay} same-day, ${followUp} follow-up).`,
      );
      await loadRemindersOutbox();
    } catch {
      setRemindersError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটি হয়েছে।'
          : 'Network error while processing reminders.',
      );
    } finally {
      setRemindersProcessing(false);
    }
  }

  if (!activeChamber) {
    return (
      <section className="rounded-2xl border border-border bg-surface p-6 text-center">
        <h1 className="text-xl font-bold text-foreground">
          {locale === 'bn' ? 'কোনো চেম্বার পাওয়া যায়নি' : 'No Chambers Assigned'}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {locale === 'bn'
            ? 'আপনার অ্যাকাউন্টের জন্য কোনো সক্রিয় চেম্বার নির্ধারিত নেই।'
            : 'There are no active chambers assigned to your staff account.'}
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Chamber & Session Header */}
      <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Building2
                className="h-5 w-5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {activeChamber.name[locale]}
              </h1>
              <BookingModeBadge
                mode={activeChamber.bookingMode}
                locale={locale}
              />
              {activeSession ? (
                <SessionStatusBadge
                  status={activeSession.status}
                  locale={locale}
                />
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground sm:text-sm">
              <span>{activeChamber.area[locale]}</span>
              {activeSession ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <Clock className="h-4 w-4 text-primary" aria-hidden={true} />
                  <span>
                    {formatDateLabel(activeSession.date, locale)} ·{' '}
                    {formatTime12h(activeSession.startTime, locale)} –{' '}
                    {formatTime12h(activeSession.endTime, locale)}
                  </span>
                </span>
              ) : null}
              {activeSession && activeSession.delayMinutes > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warning)] px-2.5 py-0.5 text-xs font-semibold text-[var(--foreground)]">
                  <ClockAlert className="h-3.5 w-3.5" aria-hidden={true} />
                  <span>
                    {locale === 'bn'
                      ? `${formatDigits(activeSession.delayMinutes, 'bn')} মিনিট বিলম্ব`
                      : `Delayed +${activeSession.delayMinutes}m`}
                  </span>
                </span>
              ) : null}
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
                    ? 'লাইভ যুক্ত'
                    : 'Live'
                  : locale === 'bn'
                    ? 'স্বয়ংক্রিয় সিঙ্ক'
                    : 'Live Sync'}
              </span>
            </span>

            <button
              type="button"
              onClick={() => void refreshWorkspace()}
              disabled={refreshing}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden={true}
              />
              <span>{locale === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenRemindersDrawer}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Bell className="h-4 w-4 text-primary" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'রিমাইন্ডার ও এসএমএস' : 'Reminders & SMS'}
              </span>
            </button>

            {activeChamber.bookingMode === 'full' &&
            activeSession &&
            !isSessionLocked ? (
              <button
                type="button"
                onClick={() => setWalkInOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <UserPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>
                  {locale === 'bn' ? 'ওয়াক-ইন / ফোন' : 'Walk-in / Phone'}
                </span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Quota Meters & Chamber Mode Guidance */}
        {activeSession ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div
              data-testid="quota-online-meter"
              className="rounded-xl border border-border bg-muted/50 p-3.5"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <span>
                  {locale === 'bn' ? 'অনলাইন কোটা' : 'Online Quota'}
                </span>
                <span className="text-foreground tabular-nums">
                  {formatDigits(activeSession.onlineBooked, locale)} /{' '}
                  {formatDigits(activeSession.onlineCapacity, locale)}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      activeSession.onlineCapacity > 0
                        ? Math.round(
                            (activeSession.onlineBooked /
                              activeSession.onlineCapacity) *
                              100,
                          )
                        : 0,
                    )}%`,
                  }}
                />
              </div>
            </div>

            {activeChamber.bookingMode === 'full' ? (
              <div
                data-testid="quota-walkin-meter"
                className="rounded-xl border border-border bg-muted/50 p-3.5"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                  <span>
                    {locale === 'bn' ? 'ওয়াক-ইন কোটা' : 'Walk-in Quota'}
                  </span>
                  <span className="text-foreground tabular-nums">
                    {formatDigits(activeSession.walkInBooked, locale)} /{' '}
                    {formatDigits(activeSession.walkInCapacity, locale)}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        activeSession.walkInCapacity > 0
                          ? Math.round(
                              (activeSession.walkInBooked /
                                activeSession.walkInCapacity) *
                                100,
                            )
                          : 0,
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : activeChamber.bookingMode === 'quota' ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/70 p-3.5 sm:col-span-2">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden={true}
                />
                <p className="text-xs leading-relaxed text-foreground">
                  {locale === 'bn'
                    ? 'এই ডায়াগনস্টিক সেন্টার নিজস্ব ওয়াক-ইন ডেস্ক পরিচালনা করে (ওয়াক-ইন কোটা ০)। এখানে শুধু মাইচেম্বারের অনলাইন কোটার রোগীদের উপস্থিতি, সিরিয়াল ও সমাপ্তি পরিচালনা করুন।'
                    : 'This diagnostic centre runs its own walk-in desk (walk-in capacity 0). Manage check-in, calling, and completion for MyChamber online quota patients here.'}
                </p>
              </div>
            ) : null}

            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="text-xs font-semibold text-muted-foreground">
                {locale === 'bn' ? 'অপেক্ষমাণ সারসংক্ষেপ' : 'Waiting Summary'}
              </p>
              <p className="mt-1 text-sm font-bold text-foreground tabular-nums">
                {locale === 'bn'
                  ? `উপস্থিত ${formatDigits(counts.arrived, 'bn')} · বুকড ${formatDigits(counts.booked, 'bn')} · সম্পন্ন ${formatDigits(counts.done, 'bn')}`
                  : `${counts.arrived} arrived · ${counts.booked} booked · ${counts.done} done`}
              </p>
            </div>

            {workspace.cashVisible ? (
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <p className="text-xs font-semibold text-muted-foreground">
                  {locale === 'bn' ? 'আজকের সংগৃহীত ক্যাশ' : 'Session Cash'}
                </p>
                <p className="mt-1 text-base font-bold text-primary tabular-nums">
                  {formatBdt(activeSession.expectedCash ?? 0, locale)}
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-border bg-muted/60 p-4 text-sm text-foreground">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
              aria-hidden={true}
            />
            <span>
              {activeChamber.bookingMode === 'info_only'
                ? locale === 'bn'
                  ? 'এই চেম্বারটি শুধুমাত্র তথ্য ভিত্তিক — এখানে কোনো লাইভ কিউ নেই।'
                  : 'This chamber is Info Only and does not run a live serial queue.'
                : locale === 'bn'
                  ? 'আজ এই চেম্বারের কোনো সেশন নির্ধারিত নেই।'
                  : 'No session is scheduled today for this chamber.'}
            </span>
          </div>
        )}
      </section>

      {boardError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-4 py-3 text-sm text-[var(--danger)]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden={true}
            />
            <span>{boardError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBoardError(null)}
            aria-label={locale === 'bn' ? 'বন্ধ করুন' : 'Dismiss error'}
            className="rounded p-1 hover:bg-[#B3261E]/10"
          >
            <X className="h-4 w-4" aria-hidden={true} />
          </button>
        </div>
      ) : null}

      {boardNotice ? (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-[#2E7D4F]/30 bg-[#E8F5EE] px-4 py-3 text-sm text-[var(--success)]"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden={true}
            />
            <span>{boardNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setBoardNotice(null)}
            aria-label={locale === 'bn' ? 'বন্ধ করুন' : 'Dismiss notice'}
            className="rounded p-1 hover:bg-[#2E7D4F]/10"
          >
            <X className="h-4 w-4" aria-hidden={true} />
          </button>
        </div>
      ) : null}

      {/* Confirmation Banner for 409 NO_ARRIVED_PATIENTS */}
      {confirmCallBooked ? (
        <div
          role="alertdialog"
          aria-labelledby="confirm-call-booked-title"
          className="rounded-2xl border border-[#D99B26] bg-[var(--warning)]/20 p-4 shadow-xs"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-foreground"
                aria-hidden={true}
              />
              <div>
                <h2
                  id="confirm-call-booked-title"
                  className="text-sm font-bold text-foreground"
                >
                  {confirmCallBooked.message}
                </h2>
                {confirmCallBooked.nextBookedSerial ? (
                  <p className="mt-0.5 text-xs text-foreground/80">
                    {locale === 'bn'
                      ? `পরবর্তী বুকড সিরিয়াল: #${formatDigits(confirmCallBooked.nextBookedSerial, 'bn')}`
                      : `Next booked serial: #${confirmCallBooked.nextBookedSerial} (${confirmCallBooked.bookedCount ?? 1} waiting)`}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmCallBooked(null)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {locale === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleNext(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <ArrowRight className="h-4 w-4" aria-hidden={true} />
                <span>
                  {locale === 'bn'
                    ? 'বুকড রোগীকে ডাকুন'
                    : 'Call Booked Patient'}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Door QR Approval Strip (Full chambers only; Approve/Reject NEVER use Coral) */}
      {activeChamber.bookingMode === 'full' &&
      activeSession &&
      pendingDoorRequests.length > 0 ? (
        <section
          data-testid="door-qr-approval-strip"
          aria-labelledby="door-qr-strip-heading"
          className="rounded-2xl border border-primary/25 bg-surface p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                <QrCode className="h-4 w-4" aria-hidden={true} />
              </span>
              <div>
                <h2
                  id="door-qr-strip-heading"
                  className="text-sm font-bold text-foreground"
                >
                  {locale === 'bn'
                    ? `ডোর কিউআর অনুমোদন (${formatDigits(pendingDoorRequests.length, 'bn')})`
                    : `Door QR Walk-In Requests (${pendingDoorRequests.length})`}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {locale === 'bn'
                    ? 'অনুমোদন না করা পর্যন্ত ওয়াক-ইন কোটা খরচ হয় না।'
                    : 'Walk-in capacity is not consumed until you approve a request.'}
                </p>
              </div>
            </div>
          </div>

          <ul className="mt-3 divide-y divide-border">
            {pendingDoorRequests.map((req) => {
              const busy = doorBusyId === req.id;
              return (
                <li
                  key={req.id}
                  className="flex flex-col gap-3 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">
                        {req.patientName}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#D99B26] bg-[var(--warning)]/30 px-2 py-0.5 text-[11px] font-semibold text-foreground">
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                        {locale === 'bn' ? 'অপেক্ষমাণ' : 'Pending Door'}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatDigits(req.age, locale)}{' '}
                        {locale === 'bn' ? 'বছর' : 'yrs'} · {req.phone}
                      </span>
                      <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                        {getVisitTypeLabel(req.visitType, locale)}
                      </span>
                    </div>
                    {req.chiefComplaint ? (
                      <p className="text-xs text-muted-foreground">
                        {req.chiefComplaint}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy || isSessionLocked}
                      onClick={() => void handleDoorRequestReview(req, 'approve')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden={true}
                        />
                      ) : (
                        <Check className="h-4 w-4" aria-hidden={true} />
                      )}
                      <span>{locale === 'bn' ? 'অনুমোদন' : 'Approve'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || isSessionLocked}
                      onClick={() => void handleDoorRequestReview(req, 'reject')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" aria-hidden={true} />
                      <span>{locale === 'bn' ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Now Serving & Session Action Controls */}
      {activeSession ? (
        <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border border-border bg-muted text-foreground">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {locale === 'bn' ? 'চলছে' : 'NOW'}
                </span>
                <span className="text-2xl font-bold leading-none text-primary tabular-nums">
                  #
                  {formatDigits(
                    inConsultationApt?.serial ?? activeSession.currentSerial,
                    locale,
                  )}
                </span>
              </div>

              <div className="min-w-0 space-y-1">
                <h2 className="text-sm font-bold text-muted-foreground">
                  {locale === 'bn' ? 'বর্তমানে পরামর্শ কক্ষে' : 'Currently In Room'}
                </h2>
                {inConsultationApt ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-bold text-foreground">
                        {inConsultationApt.patientSnapshot.name}
                      </p>
                      <StatusBadge
                        status={inConsultationApt.status}
                        locale={locale}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDigits(inConsultationApt.patientSnapshot.age, locale)}{' '}
                      {locale === 'bn' ? 'বছর' : 'yrs'} ·{' '}
                      <span className="tabular-nums">
                        {inConsultationApt.patientSnapshot.phone}
                      </span>{' '}
                      · {getVisitTypeLabel(inConsultationApt.visitType, locale)}
                    </p>
                  </>
                ) : (
                  <p className="text-base font-semibold text-foreground">
                    {locale === 'bn'
                      ? 'এখনো কোনো রোগী কক্ষে নেই'
                      : 'No patient currently in consultation'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {inConsultationApt && !isSessionLocked ? (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    void handleAppointmentTransition(inConsultationApt.id, {
                      status: 'done',
                    })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#2E7D4F]/30 bg-[#E8F5EE] px-3.5 py-2 text-xs font-semibold text-[var(--success)] transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden={true} />
                  <span>{locale === 'bn' ? 'সম্পন্ন' : 'Complete'}</span>
                </button>
              ) : null}

              <button
                type="button"
                disabled={actionBusy || !workspace.canUndo || isSessionLocked}
                onClick={() => void handleUndo()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" aria-hidden={true} />
                <span>{locale === 'bn' ? 'পূর্বাবস্থা' : 'Undo'}</span>
              </button>

              <button
                type="button"
                disabled={actionBusy || isSessionLocked}
                onClick={() => {
                  setDelayMinutesInput(String(activeSession.delayMinutes));
                  setDelayError(null);
                  setDelayModalOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ClockAlert className="h-4 w-4" aria-hidden={true} />
                <span>{locale === 'bn' ? 'বিলম্ব' : 'Delay'}</span>
              </button>

              <button
                type="button"
                disabled={actionBusy || isSessionLocked}
                onClick={() => {
                  setCancelError(null);
                  setCancelModalOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#B3261E]/30 bg-[#FDECEC] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CalendarX2 className="h-4 w-4" aria-hidden={true} />
                <span>{locale === 'bn' ? 'দিন বাতিল' : 'Cancel Day'}</span>
              </button>

              <button
                type="button"
                disabled={actionBusy || isSessionLocked}
                onClick={() => setEndSessionOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Lock className="h-4 w-4" aria-hidden={true} />
                <span>{locale === 'bn' ? 'সেশন শেষ' : 'End Session'}</span>
              </button>

              {/* SOLE CORAL CTA ON ASSISTANT PANEL */}
              <button
                type="button"
                disabled={actionBusy || isSessionLocked}
                onClick={() => void handleNext(false)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--action)] px-5 py-2.5 text-sm font-bold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {actionBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
                ) : (
                  <Stethoscope className="h-4 w-4" aria-hidden={true} />
                )}
                <span>{locale === 'bn' ? 'পরবর্তী রোগী' : 'Next'}</span>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* Live Queue Table / Cards */}
      {activeSession ? (
        <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden={true}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label={
                  locale === 'bn'
                    ? 'সিরিয়াল, নাম বা মোবাইল দিয়ে খুঁজুন'
                    : 'Search by serial, name, or phone'
                }
                placeholder={
                  locale === 'bn'
                    ? 'সিরিয়াল #, নাম বা মোবাইল...'
                    : 'Search serial #, name, or phone...'
                }
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div
              role="group"
              aria-label={locale === 'bn' ? 'অবস্থা ফিল্টার' : 'Status filters'}
              className="flex flex-wrap items-center gap-2"
            >
              {(
                [
                  { id: 'all', en: 'All', bn: 'সব' },
                  { id: 'waiting', en: 'Waiting', bn: 'অপেক্ষমাণ' },
                  { id: 'skipped', en: 'Skipped', bn: 'স্কিপড' },
                  { id: 'done', en: 'Done', bn: 'সম্পন্ন' },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-surface text-foreground hover:bg-muted'
                    }`}
                  >
                    {locale === 'bn' ? tab.bn : tab.en}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredAppointments.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'এই তালিকায় কোনো রোগী পাওয়া যায়নি।'
                : 'No patients match this filter.'}
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {filteredAppointments.map((apt) => {
                const canArrive =
                  !isSessionLocked &&
                  (apt.status === 'booked' || apt.status === 'skipped');
                const canSkip =
                  !isSessionLocked &&
                  (apt.status === 'arrived' ||
                    apt.status === 'in_consultation');
                const canPrioritize =
                  !isSessionLocked &&
                  (apt.status === 'booked' ||
                    apt.status === 'arrived' ||
                    apt.status === 'skipped');
                const canNoShowOrCancel =
                  !isSessionLocked &&
                  (apt.status === 'booked' ||
                    apt.status === 'arrived' ||
                    apt.status === 'skipped');
                const canCollectFee =
                  !isSessionLocked &&
                  workspace.cashVisible &&
                  apt.status !== 'cancelled';

                return (
                  <li
                    key={apt.id}
                    className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex min-w-[2.75rem] items-center justify-center rounded-lg border border-border bg-muted px-2 py-1 text-sm font-bold text-foreground tabular-nums">
                          #{formatDigits(apt.serial, locale)}
                        </span>

                        <span className="text-base font-bold text-foreground">
                          {apt.patientSnapshot.name}
                        </span>

                        <StatusBadge status={apt.status} locale={locale} />

                        <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                          {getSourceLabel(apt.source, locale)}
                        </span>

                        {apt.priorityReason ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#D99B26] bg-[var(--warning)] px-2.5 py-0.5 text-xs font-semibold text-[var(--foreground)]">
                            <AlertTriangle
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden={true}
                            />
                            <span>
                              {locale === 'bn' ? 'জরুরি:' : 'Urgent:'}{' '}
                              {apt.priorityReason}
                            </span>
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>
                          {formatDigits(apt.patientSnapshot.age, locale)}{' '}
                          {locale === 'bn' ? 'বছর' : 'yrs'}
                        </span>
                        <span className="font-mono tabular-nums">
                          {apt.patientSnapshot.phone}
                        </span>
                        <span>{getVisitTypeLabel(apt.visitType, locale)}</span>
                        {workspace.cashVisible ? (
                          <span className="font-semibold text-foreground tabular-nums">
                            {locale === 'bn' ? 'ফি:' : 'Fee:'}{' '}
                            {formatBdt(apt.feePaid, locale)} /{' '}
                            {formatBdt(apt.feeExpected, locale)}
                          </span>
                        ) : null}
                        {apt.chiefComplaint ? (
                          <span className="text-foreground/80">
                            {apt.chiefComplaint}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canArrive ? (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            void handleAppointmentTransition(apt.id, {
                              status: 'arrived',
                            })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <UserCheck className="h-4 w-4" aria-hidden={true} />
                          <span>
                            {locale === 'bn' ? 'উপস্থিত' : 'Mark Arrived'}
                          </span>
                        </button>
                      ) : null}

                      {canSkip ? (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            void handleAppointmentTransition(apt.id, {
                              action: 'skip',
                            })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#D99B26] bg-[var(--warning)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <FastForward className="h-4 w-4" aria-hidden={true} />
                          <span>{locale === 'bn' ? 'স্কিপ' : 'Skip'}</span>
                        </button>
                      ) : null}

                      {canPrioritize ? (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => {
                            setPriorityTarget(apt);
                            setPriorityReasonInput(apt.priorityReason ?? '');
                            setPriorityError(null);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <AlertTriangle
                            className="h-4 w-4 text-primary"
                            aria-hidden={true}
                          />
                          <span>{locale === 'bn' ? 'জরুরি' : 'Urgent'}</span>
                        </button>
                      ) : null}

                      {canCollectFee ? (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => openPaymentModal(apt)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Banknote className="h-4 w-4" aria-hidden={true} />
                          <span>{locale === 'bn' ? 'ফি গ্রহণ' : 'Fee'}</span>
                        </button>
                      ) : null}

                      {canNoShowOrCancel ? (
                        <>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void handleAppointmentTransition(apt.id, {
                                status: 'no_show',
                              })
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <UserX className="h-4 w-4" aria-hidden={true} />
                            <span>
                              {locale === 'bn' ? 'অনুপস্থিত' : 'No Show'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void handleAppointmentTransition(apt.id, {
                                status: 'cancelled',
                              })
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#B3261E]/30 bg-[#FDECEC] px-3 py-2 text-xs font-medium text-[var(--danger)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <XCircle className="h-4 w-4" aria-hidden={true} />
                            <span>{locale === 'bn' ? 'বাতিল' : 'Cancel'}</span>
                          </button>
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Walk-in / Phone Modal */}
      {activeSession && activeChamber.bookingMode === 'full' ? (
        <WalkInModal
          isOpen={walkInOpen}
          session={activeSession}
          chamber={activeChamber}
          cashVisible={workspace.cashVisible}
          onClose={() => setWalkInOpen(false)}
          onCreated={() => {
            setWalkInOpen(false);
            setBoardNotice(
              locale === 'bn'
                ? 'নতুন ওয়াক-ইন / ফোন সিরিয়াল যোগ হয়েছে।'
                : 'Walk-in / phone serial registered.',
            );
            void refreshWorkspace();
          }}
        />
      ) : null}

      {/* End Session Reconciliation Modal */}
      {activeSession ? (
        <EndSessionModal
          isOpen={endSessionOpen}
          session={activeSession}
          appointments={workspace.appointments}
          upcomingOpenSessions={workspace.upcomingOpenSessions}
          cashVisible={workspace.cashVisible}
          onClose={() => setEndSessionOpen(false)}
          onEnded={() => {
            setEndSessionOpen(false);
            setBoardNotice(
              locale === 'bn'
                ? 'সেশন সফলভাবে সমাপ্ত ও হিসাব মিলানো হয়েছে।'
                : 'Session ended and cash drawer reconciled.',
            );
            void refreshWorkspace();
          }}
        />
      ) : null}

      {/* Delay Modal */}
      {delayModalOpen && activeSession ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3B40]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delay-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-lg">
            <h2
              id="delay-modal-title"
              className="text-lg font-bold text-foreground"
            >
              {locale === 'bn' ? 'সেশন বিলম্ব ঘোষণা' : 'Announce Session Delay'}
            </h2>
            <form
              onSubmit={(e) => void handleSubmitDelay(e)}
              className="mt-4 space-y-4"
            >
              {delayError ? (
                <p
                  role="alert"
                  className="rounded-lg bg-[#FDECEC] px-3 py-2 text-xs text-[var(--danger)]"
                >
                  {delayError}
                </p>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {[15, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDelayMinutesInput(String(mins))}
                    className="min-h-[44px] rounded-lg border border-border bg-muted px-3 py-2 text-xs font-semibold text-foreground hover:bg-border/60"
                  >
                    +{formatDigits(mins, locale)}{' '}
                    {locale === 'bn' ? 'মিঃ' : 'min'}
                  </button>
                ))}
              </div>

              <div>
                <label
                  htmlFor="delay-minutes-input"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn'
                    ? 'মোট বিলম্ব (মিনিট, ০–৩৬০)'
                    : 'Total Delay (Minutes, 0–360)'}
                </label>
                <input
                  id="delay-minutes-input"
                  type="number"
                  min={0}
                  max={360}
                  required
                  value={delayMinutesInput}
                  onChange={(e) => setDelayMinutesInput(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDelayModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted"
                >
                  {locale === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-95"
                >
                  {locale === 'bn' ? 'বিলম্ব সংরক্ষণ' : 'Save Delay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Cancel Day Modal */}
      {cancelModalOpen && activeSession ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3B40]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-session-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-lg">
            <h2
              id="cancel-session-modal-title"
              className="text-lg font-bold text-foreground"
            >
              {locale === 'bn'
                ? 'আজকের সেশন বাতিল নিশ্চিত করুন'
                : 'Cancel Chamber Session'}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'সকল অপেক্ষমাণ রোগীকে এসএমএস বিজ্ঞপ্তি পাঠানো হবে।'
                : 'All waiting patients will receive an SMS cancellation notice.'}
            </p>
            <form
              onSubmit={(e) => void handleSubmitCancelSession(e)}
              className="mt-4 space-y-4"
            >
              {cancelError ? (
                <p
                  role="alert"
                  className="rounded-lg bg-[#FDECEC] px-3 py-2 text-xs text-[var(--danger)]"
                >
                  {cancelError}
                </p>
              ) : null}

              <div>
                <label
                  htmlFor="cancel-session-message"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn'
                    ? 'রোগীদের জন্য বার্তা (ঐচ্ছিক)'
                    : 'Notice Message to Patients (Optional)'}
                </label>
                <textarea
                  id="cancel-session-message"
                  rows={3}
                  maxLength={500}
                  value={cancelMessageInput}
                  onChange={(e) => setCancelMessageInput(e.target.value)}
                  placeholder={
                    locale === 'bn'
                      ? 'যেমন: অনিবার্য কারণবশত আজকের চেম্বার স্থগিত করা হয়েছে।'
                      : 'e.g., Chamber postponed today due to emergency duty.'
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted"
                >
                  {locale === 'bn' ? 'ফিরে যান' : 'Keep Session'}
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="min-h-[44px] rounded-lg bg-[var(--danger)] px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
                >
                  {locale === 'bn' ? 'সেশন বাতিল করুন' : 'Confirm Cancel Day'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Urgent Priority Modal */}
      {priorityTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3B40]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="priority-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-lg">
            <h2
              id="priority-modal-title"
              className="text-lg font-bold text-foreground"
            >
              {locale === 'bn'
                ? `জরুরি অগ্রাধিকার — #${formatDigits(priorityTarget.serial, 'bn')}`
                : `Mark Urgent Priority — #${priorityTarget.serial}`}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {priorityTarget.patientSnapshot.name}
            </p>
            <form
              onSubmit={(e) => void handleSubmitPriority(e)}
              className="mt-4 space-y-4"
            >
              {priorityError ? (
                <p
                  role="alert"
                  className="rounded-lg bg-[#FDECEC] px-3 py-2 text-xs text-[var(--danger)]"
                >
                  {priorityError}
                </p>
              ) : null}

              <div>
                <label
                  htmlFor="priority-reason-input"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn'
                    ? 'জরুরি অগ্রাধিকারের কারণ *'
                    : 'Priority Reason *'}
                </label>
                <input
                  id="priority-reason-input"
                  type="text"
                  required
                  value={priorityReasonInput}
                  onChange={(e) => setPriorityReasonInput(e.target.value)}
                  placeholder={
                    locale === 'bn'
                      ? 'যেমন: শ্বাসকষ্ট, উচ্চ জ্বর'
                      : 'e.g., Acute chest discomfort, high fever'
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPriorityTarget(null)}
                  className="min-h-[44px] rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted"
                >
                  {locale === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-95"
                >
                  {locale === 'bn' ? 'অগ্রাধিকার দিন' : 'Move to Front'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Collect Fee Payment Modal */}
      {paymentTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3B40]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-lg">
            <h2
              id="payment-modal-title"
              className="text-lg font-bold text-foreground"
            >
              {locale === 'bn'
                ? `ফি সংগ্রহ — #${formatDigits(paymentTarget.serial, 'bn')}`
                : `Collect Fee — #${paymentTarget.serial}`}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {paymentTarget.patientSnapshot.name} ·{' '}
              {locale === 'bn' ? 'নির্ধারিত:' : 'Expected:'}{' '}
              {formatBdt(paymentTarget.feeExpected, locale)} ·{' '}
              {locale === 'bn' ? 'পরিশোধিত:' : 'Paid:'}{' '}
              {formatBdt(paymentTarget.feePaid, locale)}
            </p>
            <form
              onSubmit={(e) => void handleSubmitPayment(e)}
              className="mt-4 space-y-3"
            >
              {paymentError ? (
                <p
                  role="alert"
                  className="rounded-lg bg-[#FDECEC] px-3 py-2 text-xs text-[var(--danger)]"
                >
                  {paymentError}
                </p>
              ) : null}

              <div>
                <label
                  htmlFor="payment-visit-type"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'ভিজিটের ধরন' : 'Visit Type'}
                </label>
                <select
                  id="payment-visit-type"
                  value={paymentVisitType}
                  onChange={(e) =>
                    setPaymentVisitType(e.target.value as VisitType)
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground"
                >
                  <option value="new">
                    {locale === 'bn' ? 'নতুন পরামর্শ' : 'New Consultation'}
                  </option>
                  <option value="follow_up">
                    {locale === 'bn' ? 'ফলো-আপ' : 'Follow-up'}
                  </option>
                  <option value="report">
                    {locale === 'bn' ? 'রিপোর্ট দেখানো' : 'Report Review'}
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="payment-amount-input"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'পরিমাণ (৳)' : 'Amount (BDT)'}
                  </label>
                  <input
                    id="payment-amount-input"
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={paymentAmountInput}
                    onChange={(e) => setPaymentAmountInput(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="payment-discount-input"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'ছাড় (৳)' : 'Discount (BDT)'}
                  </label>
                  <input
                    id="payment-discount-input"
                    type="number"
                    min={0}
                    step="1"
                    value={paymentDiscountInput}
                    onChange={(e) => setPaymentDiscountInput(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="payment-discount-reason"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn'
                    ? 'ছাড়ের কারণ (ঐচ্ছিক)'
                    : 'Discount Reason (Optional)'}
                </label>
                <input
                  id="payment-discount-reason"
                  type="text"
                  maxLength={200}
                  value={paymentDiscountReason}
                  onChange={(e) => setPaymentDiscountReason(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="min-h-[44px] rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted"
                >
                  {locale === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-95"
                >
                  {locale === 'bn' ? 'পেমেন্ট সংরক্ষণ' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Reminders & SMS Outbox Drawer (Zero Coral buttons) */}
      {remindersOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B3B40]/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reminders-drawer-title"
        >
          <div className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface text-foreground shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <MessageSquareText className="h-4 w-4" aria-hidden={true} />
                </span>
                <div className="min-w-0">
                  <h2
                    id="reminders-drawer-title"
                    className="truncate text-sm font-bold text-foreground sm:text-base"
                  >
                    {locale === 'bn'
                      ? 'রিমাইন্ডার ও এসএমএস লগ'
                      : 'Reminders & SMS Outbox'}
                  </h2>
                  <p className="truncate text-xs text-muted-foreground tabular-nums">
                    {locale === 'bn'
                      ? `মোট ${formatDigits(remindersSummary.total, 'bn')} · আজকের ${formatDigits(remindersSummary.sameDayReminders, 'bn')} · ফলো-আপ ${formatDigits(remindersSummary.followUpReminders, 'bn')}`
                      : `${remindersSummary.total} total · ${remindersSummary.sameDayReminders} same-day · ${remindersSummary.followUpReminders} follow-up`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setRemindersOpen(false)}
                aria-label={
                  locale === 'bn' ? 'ড্রয়ার বন্ধ করুন' : 'Close reminders drawer'
                }
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <X className="h-5 w-5" aria-hidden={true} />
              </button>
            </div>

            <div className="border-b border-border bg-background p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {locale === 'bn'
                    ? 'আজকের সক্রিয় সিরিয়াল ও আগামী ১ দিনের ফলো-আপ রিমাইন্ডার নিরাপদে (ডুপ্লিকেট ছাড়া) কিউ করুন।'
                    : 'Idempotently queue today same-day reminders and upcoming follow-up SMS notices without duplicates.'}
                </p>
                <button
                  type="button"
                  disabled={remindersProcessing}
                  onClick={() => void handleProcessDueReminders()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {remindersProcessing ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden={true}
                    />
                  ) : (
                    <Send className="h-4 w-4" aria-hidden={true} />
                  )}
                  <span>
                    {locale === 'bn'
                      ? 'বকেয়া রিমাইন্ডার পাঠান'
                      : 'Process Due Reminders'}
                  </span>
                </button>
              </div>

              {remindersBanner ? (
                <div
                  role="status"
                  className="rounded-lg border border-[#2E7D4F]/30 bg-[#E8F5EE] px-3 py-2 text-xs font-medium text-[var(--success)]"
                >
                  {remindersBanner}
                </div>
              ) : null}

              {remindersError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-[#B3261E]/30 bg-[#FDECEC] px-3 py-2 text-xs font-medium text-[var(--danger)]"
                >
                  {remindersError}
                </div>
              ) : null}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
              {remindersLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
                  <span>{locale === 'bn' ? 'লোড হচ্ছে...' : 'Loading outbox...'}</span>
                </div>
              ) : remindersOutbox.length === 0 ? (
                <p className="rounded-xl border border-border bg-background p-4 text-center text-xs text-muted-foreground">
                  {locale === 'bn'
                    ? 'এখনো কোনো এসএমএস বিজ্ঞপ্তি কিউ করা হয়নি।'
                    : 'No SMS notifications queued yet.'}
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {remindersOutbox.map((item) => (
                    <li
                      key={item.id}
                      className="space-y-1.5 rounded-xl border border-border bg-background p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-foreground tabular-nums">
                          {item.recipientPhone}
                        </span>
                        <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                          {getNotificationTemplateLabel(item.template, locale)}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-foreground">
                        {item.message}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {item.status.toUpperCase()} ·{' '}
                        {new Date(item.createdAt).toLocaleString(
                          locale === 'bn' ? 'bn-BD' : 'en-GB',
                          {
                            hour: '2-digit',
                            minute: '2-digit',
                            day: '2-digit',
                            month: 'short',
                          },
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

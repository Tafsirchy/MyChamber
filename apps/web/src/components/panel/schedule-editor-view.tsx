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
  AlertTriangle,
  Building2,
  CalendarClock,
  CalendarOff,
  CalendarPlus,
  CalendarRange,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  PauseCircle,
  Plus,
  RefreshCw,
  Save,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Chamber,
  Holiday,
  Locale,
  ScheduleException,
  ScheduleRule,
  Session,
  WeekOfMonth,
} from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import {
  BookingModeBadge,
  SessionStatusBadge,
} from '@/components/site/booking-mode-badge';
import {
  formatDateLabel,
  formatDigits,
  formatRuleSchedule,
  formatTime12h,
  getDhakaTodayDate,
} from '@/components/site/formatters';
import type { Actor } from '@/server/adapters/types';
import { DoctorAccessNotice } from './doctor-access-notice';

export interface ScheduleOverviewData {
  chambers: Chamber[];
  scheduleRules: ScheduleRule[];
  scheduleExceptions: ScheduleException[];
  sessions: Session[];
  holidays: Holiday[];
}

export interface ScheduleEditorViewProps {
  actor: Actor;
  initialData: ScheduleOverviewData;
}

const WEEKDAY_OPTIONS: ReadonlyArray<{
  value: number;
  en: string;
  bn: string;
}> = [
  { value: 6, en: 'Saturday', bn: 'শনিবার' },
  { value: 0, en: 'Sunday', bn: 'রবিবার' },
  { value: 1, en: 'Monday', bn: 'সোমবার' },
  { value: 2, en: 'Tuesday', bn: 'মঙ্গলবার' },
  { value: 3, en: 'Wednesday', bn: 'বুধবার' },
  { value: 4, en: 'Thursday', bn: 'বৃহস্পতিবার' },
  { value: 5, en: 'Friday', bn: 'শুক্রবার' },
];

const WEEK_OF_MONTH_OPTIONS: ReadonlyArray<{
  value: string;
  en: string;
  bn: string;
}> = [
  { value: 'all', en: 'Every week', bn: 'প্রতি সপ্তাহ' },
  { value: '1', en: '1st week of month', bn: 'মাসের ১ম সপ্তাহ' },
  { value: '2', en: '2nd week of month', bn: 'মাসের ২য় সপ্তাহ' },
  { value: '3', en: '3rd week of month', bn: 'মাসের ৩য় সপ্তাহ' },
  { value: '4', en: '4th week of month', bn: 'মাসের ৪র্থ সপ্তাহ' },
  { value: '5', en: '5th week of month', bn: 'মাসের ৫ম সপ্তাহ' },
];

const PARITY_OPTIONS: ReadonlyArray<{
  value: 'every' | 'odd' | 'even';
  en: string;
  bn: string;
}> = [
  { value: 'every', en: 'Weekly (every week)', bn: 'সাপ্তাহিক (প্রতি সপ্তাহ)' },
  { value: 'odd', en: 'Biweekly (odd weeks)', bn: 'পাক্ষিক (বিজোড় সপ্তাহ)' },
  { value: 'even', en: 'Biweekly (even weeks)', bn: 'পাক্ষিক (জোড় সপ্তাহ)' },
];

function getParityBadgeLabel(
  parity: ScheduleRule['biweeklyParity'],
  locale: Locale,
): string | null {
  if (parity === 'every') return null;
  if (parity === 'odd') {
    return locale === 'bn' ? 'পাক্ষিক (বিজোড়)' : 'Biweekly (Odd)';
  }
  return locale === 'bn' ? 'পাক্ষিক (জোড়)' : 'Biweekly (Even)';
}

function ExceptionTypeBadge({
  type,
  locale,
}: {
  type: ScheduleException['type'];
  locale: Locale;
}) {
  if (type === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B3261E]/30 bg-[#FDECEC] px-2.5 py-1 text-xs font-semibold leading-none text-[var(--danger)]">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
        <span>{locale === 'bn' ? 'বাতিল' : 'Cancelled'}</span>
      </span>
    );
  }
  if (type === 'modified') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D99B26] bg-[var(--warning)] px-2.5 py-1 text-xs font-semibold leading-none text-[var(--foreground)]">
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
        <span>{locale === 'bn' ? 'পরিবর্তিত' : 'Modified'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2E7D4F]/30 bg-[#E8F5EE] px-2.5 py-1 text-xs font-semibold leading-none text-[var(--success)]">
      <CalendarPlus className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
      <span>{locale === 'bn' ? 'অতিরিক্ত সেশন' : 'Added Session'}</span>
    </span>
  );
}

/**
 * Calm Ink Teal & White Multi-Place Weekly Schedule Editor with zero Coral CTA buttons,
 * overlap & <30m travel-gap conflict preservation, one-off date exceptions, and 30-day session preview.
 */
export function ScheduleEditorView({
  actor,
  initialData,
}: ScheduleEditorViewProps) {
  const { locale } = useI18n();
  const isDoctor = actor.role === 'doctor' || actor.role === 'super_admin';

  const [data, setData] = useState<ScheduleOverviewData>(initialData);
  const [selectedChamberFilter, setSelectedChamberFilter] =
    useState<string>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const defaultChamberId = data.chambers[0]?.id ?? '';
  const defaultTodayDate = useMemo(() => getDhakaTodayDate(), []);

  // Weekly rule form state — preserved intact on any conflict or validation error
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleChamberId, setRuleChamberId] = useState<string>(defaultChamberId);
  const [weekday, setWeekday] = useState<string>('6');
  const [weekOfMonth, setWeekOfMonth] = useState<string>('all');
  const [biweeklyParity, setBiweeklyParity] = useState<
    'every' | 'odd' | 'even'
  >('every');
  const [startTime, setStartTime] = useState<string>('17:00');
  const [endTime, setEndTime] = useState<string>('20:00');
  const [onlineCapacity, setOnlineCapacity] = useState<string>('15');
  const [walkInCapacity, setWalkInCapacity] = useState<string>('10');
  const [ruleActive, setRuleActive] = useState<boolean>(true);
  const [isSavingRule, setIsSavingRule] = useState(false);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [ruleSuccess, setRuleSuccess] = useState<string | null>(null);

  // One-off exception form state — preserved intact on error
  const [excChamberId, setExcChamberId] = useState<string>(defaultChamberId);
  const [excDate, setExcDate] = useState<string>(defaultTodayDate);
  const [excType, setExcType] =
    useState<ScheduleException['type']>('modified');
  const [excStartTime, setExcStartTime] = useState<string>('18:00');
  const [excEndTime, setExcEndTime] = useState<string>('21:00');
  const [excOnlineCapacity, setExcOnlineCapacity] = useState<string>('15');
  const [excWalkInCapacity, setExcWalkInCapacity] = useState<string>('10');
  const [excReason, setExcReason] = useState<string>('');
  const [isSavingExc, setIsSavingExc] = useState(false);
  const [excError, setExcError] = useState<string | null>(null);
  const [excSuccess, setExcSuccess] = useState<string | null>(null);

  const chamberMap = useMemo(
    () => new Map(data.chambers.map((c) => [c.id, c])),
    [data.chambers],
  );

  const selectedRuleChamber = chamberMap.get(ruleChamberId) ?? null;
  const selectedExcChamber = chamberMap.get(excChamberId) ?? null;

  const refreshSchedule = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch('/api/v1/panel/schedule', { cache: 'no-store' });
      if (res.ok) {
        const body = (await res.json()) as Partial<ScheduleOverviewData> & {
          rules?: ScheduleRule[];
          exceptions?: ScheduleException[];
        };
        setData((prev) => ({
          chambers: Array.isArray(body.chambers)
            ? body.chambers
            : prev.chambers,
          scheduleRules: Array.isArray(body.scheduleRules)
            ? body.scheduleRules
            : Array.isArray(body.rules)
              ? body.rules
              : prev.scheduleRules,
          scheduleExceptions: Array.isArray(body.scheduleExceptions)
            ? body.scheduleExceptions
            : Array.isArray(body.exceptions)
              ? body.exceptions
              : prev.scheduleExceptions,
          sessions: Array.isArray(body.sessions)
            ? body.sessions
            : prev.sessions,
          holidays: Array.isArray(body.holidays)
            ? body.holidays
            : prev.holidays,
        }));
      }
    } catch {
      // Keep existing rendered state safely
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  if (!isDoctor) {
    return <DoctorAccessNotice />;
  }

  function startEditingRule(rule: ScheduleRule) {
    setEditingRuleId(rule.id);
    setRuleChamberId(rule.chamberId);
    setWeekday(String(rule.weekday));
    setWeekOfMonth(String(rule.weekOfMonth));
    setBiweeklyParity(rule.biweeklyParity);
    setStartTime(rule.startTime);
    setEndTime(rule.endTime);
    setOnlineCapacity(String(rule.onlineCapacity));
    setWalkInCapacity(String(rule.walkInCapacity));
    setRuleActive(rule.active);
    setRuleError(null);
    setRuleSuccess(null);
  }

  function cancelEditingRule() {
    setEditingRuleId(null);
    setRuleError(null);
    setRuleSuccess(null);
  }

  async function handleSaveWeeklyRule(e: FormEvent) {
    e.preventDefault();
    setRuleError(null);
    setRuleSuccess(null);

    const parsedWeekday = Number.parseInt(weekday, 10);
    const parsedWeekOfMonth: WeekOfMonth =
      weekOfMonth === 'all'
        ? 'all'
        : (Number.parseInt(weekOfMonth, 10) as 1 | 2 | 3 | 4 | 5);
    const parsedOnline = Math.max(0, Number.parseInt(onlineCapacity || '0', 10));
    const parsedWalkIn = Math.max(0, Number.parseInt(walkInCapacity || '0', 10));

    if (!ruleChamberId) {
      setRuleError(
        locale === 'bn'
          ? 'অনুগ্রহ করে একটি চেম্বার নির্বাচন করুন।'
          : 'Please select a chamber.',
      );
      return;
    }

    if (startTime >= endTime) {
      setRuleError(
        locale === 'bn'
          ? 'শেষ সময় অবশ্যই শুরুর সময়ের পরে হতে হবে।'
          : 'End time must be after start time.',
      );
      return;
    }

    setIsSavingRule(true);
    try {
      const payload = {
        ...(editingRuleId ? { id: editingRuleId } : {}),
        chamberId: ruleChamberId,
        weekday: parsedWeekday,
        weekOfMonth: parsedWeekOfMonth,
        biweeklyParity,
        startTime,
        endTime,
        onlineCapacity:
          selectedRuleChamber?.bookingMode === 'info_only' ? 0 : parsedOnline,
        walkInCapacity:
          selectedRuleChamber?.bookingMode === 'full' ? parsedWalkIn : 0,
        active: ruleActive,
      };

      const res = await fetch('/api/v1/panel/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await res.json()) as {
        rule?: ScheduleRule;
        sessions?: Session[];
        error?: { code?: string; message?: string };
      };

      if (!res.ok) {
        // NEVER clear or reset form inputs on conflict / validation error
        setRuleError(
          body.error?.message ??
            (locale === 'bn'
              ? 'সময়সূচি সংরক্ষণ করা যায়নি। অনুগ্রহ করে সময় ও ব্যবধান যাচাই করুন।'
              : 'Could not save schedule rule. Please check timing and 30-minute travel gaps.'),
        );
        return;
      }

      if (body.rule) {
        setData((prev) => {
          const exists = prev.scheduleRules.some((r) => r.id === body.rule!.id);
          const nextRules = exists
            ? prev.scheduleRules.map((r) =>
                r.id === body.rule!.id ? body.rule! : r,
              )
            : [...prev.scheduleRules, body.rule!];
          return {
            ...prev,
            scheduleRules: nextRules,
            sessions: Array.isArray(body.sessions)
              ? body.sessions
              : prev.sessions,
          };
        });
      }

      setEditingRuleId(null);
      setRuleSuccess(
        locale === 'bn'
          ? 'সাপ্তাহিক সময়সূচি সংরক্ষিত হয়েছে এবং আগামী ৩০ দিনের সেশন আপডেট হয়েছে।'
          : 'Weekly schedule rule saved and 30-day session preview updated.',
      );
    } catch {
      // Preserve all inputs on network failure
      setRuleError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটি। আপনার পূরণকৃত তথ্য অক্ষত আছে।'
          : 'Network error while saving schedule rule. Your form inputs have been preserved.',
      );
    } finally {
      setIsSavingRule(false);
    }
  }

  async function handleToggleRuleActive(rule: ScheduleRule) {
    setRuleError(null);
    setRuleSuccess(null);
    try {
      const res = await fetch('/api/v1/panel/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: rule.id,
          chamberId: rule.chamberId,
          weekday: rule.weekday,
          weekOfMonth: rule.weekOfMonth,
          biweeklyParity: rule.biweeklyParity,
          startTime: rule.startTime,
          endTime: rule.endTime,
          onlineCapacity: rule.onlineCapacity,
          walkInCapacity: rule.walkInCapacity,
          active: !rule.active,
        }),
      });
      const body = (await res.json()) as {
        rule?: ScheduleRule;
        sessions?: Session[];
        error?: { message?: string };
      };
      if (!res.ok) {
        setRuleError(
          body.error?.message ??
            (locale === 'bn'
              ? 'নিয়মের অবস্থা পরিবর্তন করা যায়নি।'
              : 'Could not update rule status.'),
        );
        return;
      }
      if (body.rule) {
        setData((prev) => ({
          ...prev,
          scheduleRules: prev.scheduleRules.map((r) =>
            r.id === body.rule!.id ? body.rule! : r,
          ),
          sessions: Array.isArray(body.sessions)
            ? body.sessions
            : prev.sessions,
        }));
      }
    } catch {
      setRuleError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটির কারণে পরিবর্তন ব্যর্থ হয়েছে।'
          : 'Network error while toggling rule status.',
      );
    }
  }

  async function handleSaveException(e: FormEvent) {
    e.preventDefault();
    setExcError(null);
    setExcSuccess(null);

    if (!excChamberId || !excDate) {
      setExcError(
        locale === 'bn'
          ? 'চেম্বার এবং তারিখ নির্বাচন করুন।'
          : 'Please choose a chamber and date.',
      );
      return;
    }

    if (excType !== 'cancelled' && excStartTime >= excEndTime) {
      setExcError(
        locale === 'bn'
          ? 'শেষ সময় অবশ্যই শুরুর সময়ের পরে হতে হবে।'
          : 'End time must be after start time.',
      );
      return;
    }

    setIsSavingExc(true);
    try {
      const payload: {
        kind: 'exception';
        chamberId: string;
        date: string;
        type: ScheduleException['type'];
        startTime?: string;
        endTime?: string;
        onlineCapacity?: number;
        walkInCapacity?: number;
        reason?: string;
      } = {
        kind: 'exception',
        chamberId: excChamberId,
        date: excDate,
        type: excType,
        ...(excReason.trim() ? { reason: excReason.trim() } : {}),
      };

      if (excType !== 'cancelled') {
        payload.startTime = excStartTime;
        payload.endTime = excEndTime;
        payload.onlineCapacity =
          selectedExcChamber?.bookingMode === 'info_only'
            ? 0
            : Math.max(0, Number.parseInt(excOnlineCapacity || '0', 10));
        payload.walkInCapacity =
          selectedExcChamber?.bookingMode === 'full'
            ? Math.max(0, Number.parseInt(excWalkInCapacity || '0', 10))
            : 0;
      }

      const res = await fetch('/api/v1/panel/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await res.json()) as {
        exception?: ScheduleException;
        scheduleExceptions?: ScheduleException[];
        sessions?: Session[];
        affectedCount?: number;
        error?: { message?: string };
      };

      if (!res.ok) {
        // Preserve all exception inputs on error
        setExcError(
          body.error?.message ??
            (locale === 'bn'
              ? 'তারিখ পরিবর্তন সংরক্ষণ করা যায়নি।'
              : 'Could not save one-off date exception.'),
        );
        return;
      }

      setData((prev) => ({
        ...prev,
        scheduleExceptions: Array.isArray(body.scheduleExceptions)
          ? body.scheduleExceptions
          : body.exception
            ? [
                ...prev.scheduleExceptions.filter(
                  (item) => item.id !== body.exception!.id,
                ),
                body.exception,
              ]
            : prev.scheduleExceptions,
        sessions: Array.isArray(body.sessions) ? body.sessions : prev.sessions,
      }));
      setExcReason('');
      const cancelledBookings = body.affectedCount ?? 0;
      setExcSuccess(
        cancelledBookings > 0
          ? locale === 'bn'
            ? `বিশেষ তারিখের বাতিল সংরক্ষিত হয়েছে—${formatDigits(cancelledBookings, 'bn')}টি সক্রিয় বুকিং বাতিল করে এসএমএস কিউ করা হয়েছে।`
            : `One-off date cancellation saved—${cancelledBookings} active booking(s) cancelled and SMS notices queued.`
          : locale === 'bn'
            ? 'বিশেষ তারিখের পরিবর্তন সংরক্ষিত হয়েছে।'
            : 'One-off date exception saved and sessions refreshed.',
      );
    } catch {
      setExcError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটি। আপনার পূরণকৃত তথ্য অক্ষত আছে।'
          : 'Network error while saving exception. Your inputs have been preserved.',
      );
    } finally {
      setIsSavingExc(false);
    }
  }

  const filteredRules = useMemo(
    () =>
      data.scheduleRules
        .filter(
          (r) =>
            selectedChamberFilter === 'all' ||
            r.chamberId === selectedChamberFilter,
        )
        .sort((a, b) =>
          a.weekday !== b.weekday
            ? a.weekday - b.weekday
            : a.startTime.localeCompare(b.startTime),
        ),
    [data.scheduleRules, selectedChamberFilter],
  );

  const filteredSessions = useMemo(
    () =>
      data.sessions
        .filter(
          (s) =>
            selectedChamberFilter === 'all' ||
            s.chamberId === selectedChamberFilter,
        )
        .sort((a, b) =>
          a.date !== b.date
            ? a.date.localeCompare(b.date)
            : a.startTime.localeCompare(b.startTime),
        ),
    [data.sessions, selectedChamberFilter],
  );

  const filteredExceptions = useMemo(
    () =>
      data.scheduleExceptions
        .filter(
          (ex) =>
            selectedChamberFilter === 'all' ||
            ex.chamberId === selectedChamberFilter,
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.scheduleExceptions, selectedChamberFilter],
  );

  return (
    <div className="space-y-6">
      {/* Calm Ink Teal & White Header */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-white">
            <CalendarClock className="h-5 w-5" aria-hidden={true} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {locale === 'bn'
                ? 'সাপ্তাহিক মাল্টি-চেম্বার সময়সূচি'
                : 'Weekly Multi-Place Schedule'}
            </h1>
            <p className="text-xs tabular-nums text-muted-foreground sm:text-sm">
              {locale === 'bn'
                ? `${formatDigits(data.chambers.length, 'bn')}টি চেম্বার · ${formatDigits(data.scheduleRules.filter((r) => r.active).length, 'bn')}টি সক্রিয় নিয়ম · আগামী ৩০ দিনে ${formatDigits(data.sessions.length, 'bn')}টি সেশন`
                : `${data.chambers.length} chambers · ${data.scheduleRules.filter((r) => r.active).length} active rules · ${data.sessions.length} upcoming 30-day sessions`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshSchedule()}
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
            href="/panel/leave"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <CalendarOff className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>
              {locale === 'bn' ? 'ছুটি ও বন্ধ পরিচালনা' : 'Leave Calendar'}
            </span>
          </Link>
        </div>
      </section>

      {/* Multi-Place Chambers Strip */}
      <section
        data-testid="schedule-chambers-list"
        aria-label={locale === 'bn' ? 'সক্রিয় চেম্বারসমূহ' : 'Practice chambers'}
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-foreground">
            {locale === 'bn'
              ? 'চেম্বার ও বুকিং মোড'
              : 'Chambers & Booking Modes'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedChamberFilter('all')}
              aria-pressed={selectedChamberFilter === 'all'}
              className={`inline-flex min-h-[44px] items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                selectedChamberFilter === 'all'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-foreground hover:bg-muted'
              }`}
            >
              {locale === 'bn' ? 'সব চেম্বার' : 'All Chambers'}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.chambers.map((chamber) => {
            const ruleCount = data.scheduleRules.filter(
              (r) => r.chamberId === chamber.id && r.active,
            ).length;
            const isSelected = selectedChamberFilter === chamber.id;

            return (
              <button
                key={chamber.id}
                type="button"
                onClick={() => {
                  setSelectedChamberFilter(isSelected ? 'all' : chamber.id);
                  setRuleChamberId(chamber.id);
                  setExcChamberId(chamber.id);
                }}
                aria-pressed={isSelected}
                className={`flex min-h-[44px] flex-col items-start justify-between gap-2 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isSelected
                    ? 'border-primary bg-muted/60 shadow-xs'
                    : 'border-border bg-surface hover:bg-muted/30'
                }`}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {chamber.name[locale]}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {chamber.area[locale]}
                    </p>
                  </div>
                  <Building2
                    className="h-4 w-4 shrink-0 text-primary"
                    aria-hidden={true}
                  />
                </div>

                <div className="flex w-full flex-wrap items-center justify-between gap-2 pt-1">
                  <BookingModeBadge mode={chamber.bookingMode} locale={locale} />
                  <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                    {locale === 'bn'
                      ? `${formatDigits(ruleCount, 'bn')}টি সাপ্তাহিক নিয়ম`
                      : `${ruleCount} weekly rule(s)`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main 2-Column Schedule Editor */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Weekly Rule Form + One-Off Date Exception Form */}
        <div className="space-y-6 lg:col-span-5">
          {/* Weekly / Biweekly / Monthly-Week Rule Form */}
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Plus
                  className="h-5 w-5 shrink-0 text-primary"
                  aria-hidden={true}
                />
                <h2 className="text-lg font-bold text-foreground">
                  {editingRuleId
                    ? locale === 'bn'
                      ? 'সাপ্তাহিক নিয়ম সম্পাদনা'
                      : 'Edit Weekly Rule'
                    : locale === 'bn'
                      ? 'নতুন সাপ্তাহিক নিয়ম যোগ করুন'
                      : 'Add Weekly Schedule Rule'}
                </h2>
              </div>

              {editingRuleId ? (
                <button
                  type="button"
                  onClick={cancelEditingRule}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <X className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{locale === 'bn' ? 'বাতিল' : 'Cancel'}</span>
                </button>
              ) : null}
            </div>

            <p className="mt-1.5 text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'ভিন্ন চেম্বারের সেশনের মধ্যে কমপক্ষে ৩০ মিনিট যাতায়াত বিরতি স্বয়ংক্রিয়ভাবে যাচাই করা হয়।'
                : 'Overlaps and inter-chamber travel gaps under 30 minutes are automatically checked.'}
            </p>

            <form
              data-testid="weekly-rule-form"
              onSubmit={(e) => void handleSaveWeeklyRule(e)}
              className="mt-4 space-y-4"
            >
              <div>
                <label
                  htmlFor="rule-chamber"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'চেম্বার' : 'Chamber'}
                </label>
                <select
                  id="rule-chamber"
                  value={ruleChamberId}
                  onChange={(e) => setRuleChamberId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {data.chambers.map((chamber) => (
                    <option key={chamber.id} value={chamber.id}>
                      {chamber.name[locale]} ({chamber.area[locale]})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="rule-weekday"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'বার' : 'Weekday'}
                  </label>
                  <select
                    id="rule-weekday"
                    value={weekday}
                    onChange={(e) => setWeekday(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {WEEKDAY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={String(opt.value)}>
                        {opt[locale]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="rule-week-of-month"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'মাসের সপ্তাহ' : 'Week of Month'}
                  </label>
                  <select
                    id="rule-week-of-month"
                    value={weekOfMonth}
                    onChange={(e) => setWeekOfMonth(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {WEEK_OF_MONTH_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt[locale]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="rule-parity"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'পুনরাবৃত্তি' : 'Recurrence'}
                </label>
                <select
                  id="rule-parity"
                  value={biweeklyParity}
                  onChange={(e) =>
                    setBiweeklyParity(
                      e.target.value as 'every' | 'odd' | 'even',
                    )
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {PARITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt[locale]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="rule-start-time"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'শুরুর সময়' : 'Start Time'}
                  </label>
                  <input
                    id="rule-start-time"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rule-end-time"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'শেষ সময়' : 'End Time'}
                  </label>
                  <input
                    id="rule-end-time"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="rule-online-capacity"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'অনলাইন কোটা' : 'Online Capacity'}
                  </label>
                  <input
                    id="rule-online-capacity"
                    type="number"
                    min={0}
                    max={200}
                    value={onlineCapacity}
                    onChange={(e) => setOnlineCapacity(e.target.value)}
                    disabled={selectedRuleChamber?.bookingMode === 'info_only'}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:bg-muted disabled:text-muted-foreground"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rule-walkin-capacity"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'ওয়াক-ইন কোটা' : 'Walk-in Capacity'}
                  </label>
                  <input
                    id="rule-walkin-capacity"
                    type="number"
                    min={0}
                    max={200}
                    value={walkInCapacity}
                    onChange={(e) => setWalkInCapacity(e.target.value)}
                    disabled={selectedRuleChamber?.bookingMode !== 'full'}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:bg-muted disabled:text-muted-foreground"
                  />
                </div>
              </div>

              {selectedRuleChamber?.bookingMode === 'quota' ? (
                <p className="rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  {locale === 'bn'
                    ? 'এই চেম্বারটি অনলাইন কোটা মোডে আছে—ওয়াক-ইন সিরিয়াল হাসপাতাল ডেস্ক থেকে পরিচালিত হয়।'
                    : 'Online Quota chamber: walk-in serials are managed separately by the hospital desk.'}
                </p>
              ) : null}

              {selectedRuleChamber?.bookingMode === 'info_only' ? (
                <p className="rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  {locale === 'bn'
                    ? 'শুধু তথ্য চেম্বার—সময়সূচি দেখানো হবে, তবে অনলাইন বুকিং বন্ধ থাকবে।'
                    : 'Info Only chamber: schedule hours display publicly with online booking disabled.'}
                </p>
              ) : null}

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={ruleActive}
                  onChange={(e) => setRuleActive(e.target.checked)}
                  className="h-4 w-4 rounded border-border text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
                <span>
                  {locale === 'bn'
                    ? 'সক্রিয় নিয়ম (আগামী ৩০ দিনের সেশন তৈরি করবে)'
                    : 'Active rule (generates upcoming 30-day sessions)'}
                </span>
              </label>

              {ruleError ? (
                <div
                  role="alert"
                  data-testid="weekly-rule-error"
                  className="flex items-start gap-2 rounded-xl border border-[#B3261E]/35 bg-[#FDECEC] p-3 text-xs font-medium text-[var(--danger)]"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden={true}
                  />
                  <span>{ruleError}</span>
                </div>
              ) : null}

              {ruleSuccess ? (
                <div
                  role="status"
                  data-testid="weekly-rule-success"
                  className="flex items-start gap-2 rounded-xl border border-[#2E7D4F]/35 bg-[#E8F5EE] p-3 text-xs font-medium text-[var(--success)]"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden={true}
                  />
                  <span>{ruleSuccess}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={isSavingRule}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              >
                {isSavingRule ? (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin"
                    aria-hidden={true}
                  />
                ) : (
                  <Save className="h-4 w-4 shrink-0" aria-hidden={true} />
                )}
                <span>
                  {editingRuleId
                    ? locale === 'bn'
                      ? 'নিয়ম আপডেট করুন'
                      : 'Update Weekly Rule'
                    : locale === 'bn'
                      ? 'সাপ্তাহিক নিয়ম সংরক্ষণ করুন'
                      : 'Save Weekly Rule'}
                </span>
              </button>
            </form>
          </section>

          {/* One-Off Date Exception Form */}
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
            <div className="flex items-center gap-2">
              <CalendarRange
                className="h-5 w-5 shrink-0 text-primary"
                aria-hidden={true}
              />
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'বিশেষ তারিখের পরিবর্তন'
                  : 'One-Off Date Exception'}
              </h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'কোনো একটি নির্দিষ্ট তারিখের সেশন বাতিল, সময় পরিবর্তন অথবা অতিরিক্ত সেশন যোগ করুন।'
                : 'Cancel, adjust hours/capacity, or add an extra session for a single date.'}
            </p>

            <form
              data-testid="schedule-exception-form"
              onSubmit={(e) => void handleSaveException(e)}
              className="mt-4 space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="exc-chamber"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'চেম্বার (বিশেষ)' : 'Exception Chamber'}
                  </label>
                  <select
                    id="exc-chamber"
                    value={excChamberId}
                    onChange={(e) => setExcChamberId(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {data.chambers.map((chamber) => (
                      <option key={chamber.id} value={chamber.id}>
                        {chamber.name[locale]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="exc-date"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'তারিখ' : 'Exception Date'}
                  </label>
                  <input
                    id="exc-date"
                    type="date"
                    value={excDate}
                    onChange={(e) => setExcDate(e.target.value)}
                    required
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="exc-type"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'পরিবর্তনের ধরন' : 'Exception Type'}
                </label>
                <select
                  id="exc-type"
                  value={excType}
                  onChange={(e) =>
                    setExcType(e.target.value as ScheduleException['type'])
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <option value="modified">
                    {locale === 'bn'
                      ? 'সময়/কোটা পরিবর্তন (Modified)'
                      : 'Modified hours or capacity'}
                  </option>
                  <option value="added">
                    {locale === 'bn'
                      ? 'অতিরিক্ত সেশন যোগ (Added)'
                      : 'Added extra one-off session'}
                  </option>
                  <option value="cancelled">
                    {locale === 'bn'
                      ? 'সেশন বাতিল (Cancelled)'
                      : 'Cancelled single date'}
                  </option>
                </select>
              </div>

              {excType !== 'cancelled' ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="exc-start-time"
                        className="block text-xs font-semibold text-foreground"
                      >
                        {locale === 'bn'
                          ? 'বিশেষ শুরুর সময়'
                          : 'Exception Start Time'}
                      </label>
                      <input
                        id="exc-start-time"
                        type="time"
                        value={excStartTime}
                        onChange={(e) => setExcStartTime(e.target.value)}
                        required
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="exc-end-time"
                        className="block text-xs font-semibold text-foreground"
                      >
                        {locale === 'bn'
                          ? 'বিশেষ শেষ সময়'
                          : 'Exception End Time'}
                      </label>
                      <input
                        id="exc-end-time"
                        type="time"
                        value={excEndTime}
                        onChange={(e) => setExcEndTime(e.target.value)}
                        required
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="exc-online-cap"
                        className="block text-xs font-semibold text-foreground"
                      >
                        {locale === 'bn'
                          ? 'বিশেষ অনলাইন কোটা'
                          : 'Exception Online Capacity'}
                      </label>
                      <input
                        id="exc-online-cap"
                        type="number"
                        min={0}
                        max={200}
                        value={excOnlineCapacity}
                        onChange={(e) => setExcOnlineCapacity(e.target.value)}
                        disabled={
                          selectedExcChamber?.bookingMode === 'info_only'
                        }
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:bg-muted disabled:text-muted-foreground"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="exc-walkin-cap"
                        className="block text-xs font-semibold text-foreground"
                      >
                        {locale === 'bn'
                          ? 'বিশেষ ওয়াক-ইন কোটা'
                          : 'Exception Walk-in Capacity'}
                      </label>
                      <input
                        id="exc-walkin-cap"
                        type="number"
                        min={0}
                        max={200}
                        value={excWalkInCapacity}
                        onChange={(e) => setExcWalkInCapacity(e.target.value)}
                        disabled={selectedExcChamber?.bookingMode !== 'full'}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:bg-muted disabled:text-muted-foreground"
                      />
                    </div>
                  </div>
                </>
              ) : null}

              <div>
                <label
                  htmlFor="exc-reason"
                  className="block text-xs font-semibold text-foreground"
                >
                  {locale === 'bn' ? 'কারণ (ঐচ্ছিক)' : 'Reason (Optional)'}
                </label>
                <input
                  id="exc-reason"
                  type="text"
                  maxLength={300}
                  value={excReason}
                  onChange={(e) => setExcReason(e.target.value)}
                  placeholder={
                    locale === 'bn'
                      ? 'যেমন: সেমিনারের কারণে সময় ১ ঘণ্টা পিছানো হয়েছে'
                      : 'e.g., Shifted 1 hour later for hospital rounds'
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>

              {excError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#B3261E]/35 bg-[#FDECEC] p-3 text-xs font-medium text-[var(--danger)]"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden={true}
                  />
                  <span>{excError}</span>
                </div>
              ) : null}

              {excSuccess ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-[#2E7D4F]/35 bg-[#E8F5EE] p-3 text-xs font-medium text-[var(--success)]"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden={true}
                  />
                  <span>{excSuccess}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={isSavingExc}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              >
                {isSavingExc ? (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin"
                    aria-hidden={true}
                  />
                ) : (
                  <CalendarPlus
                    className="h-4 w-4 shrink-0"
                    aria-hidden={true}
                  />
                )}
                <span>
                  {locale === 'bn'
                    ? 'বিশেষ তারিখ সংরক্ষণ করুন'
                    : 'Save Date Exception'}
                </span>
              </button>
            </form>
          </section>
        </div>

        {/* Right Column: Weekly Rules List & Saved Exceptions */}
        <div className="space-y-6 lg:col-span-7">
          {/* Weekly Rules List */}
          <section
            data-testid="weekly-rules-list"
            className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'নির্ধারিত সাপ্তাহিক সময়সূচি'
                  : 'Weekly Schedule Rules'}
              </h2>
              <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                {formatDigits(filteredRules.length, locale)}
              </span>
            </div>

            {filteredRules.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-background p-6 text-center text-sm text-muted-foreground">
                {locale === 'bn'
                  ? 'এই চেম্বারের জন্য কোনো সাপ্তাহিক নিয়ম নেই।'
                  : 'No weekly schedule rules configured for this filter yet.'}
              </p>
            ) : (
              <ul className="space-y-3">
                {filteredRules.map((rule) => {
                  const chamber = chamberMap.get(rule.chamberId);
                  const parityLabel = getParityBadgeLabel(
                    rule.biweeklyParity,
                    locale,
                  );

                  return (
                    <li
                      key={rule.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-4"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-foreground">
                            {chamber?.name[locale] ?? rule.chamberId}
                          </span>
                          {chamber ? (
                            <BookingModeBadge
                              mode={chamber.bookingMode}
                              locale={locale}
                            />
                          ) : null}
                          {rule.active ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#2E7D4F]/30 bg-[#E8F5EE] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--success)]">
                              <CheckCircle2
                                className="h-3 w-3 shrink-0"
                                aria-hidden={true}
                              />
                              <span>
                                {locale === 'bn' ? 'সক্রিয়' : 'Active'}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#D99B26] bg-[var(--warning)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--foreground)]">
                              <PauseCircle
                                className="h-3 w-3 shrink-0"
                                aria-hidden={true}
                              />
                              <span>
                                {locale === 'bn' ? 'স্থগিত' : 'Paused'}
                              </span>
                            </span>
                          )}
                          {parityLabel ? (
                            <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-primary">
                              {parityLabel}
                            </span>
                          ) : null}
                        </div>

                        <p className="text-sm font-medium tabular-nums text-foreground">
                          {formatRuleSchedule(rule, locale)}
                        </p>

                        <p className="text-xs tabular-nums text-muted-foreground">
                          {locale === 'bn'
                            ? `অনলাইন কোটা: ${formatDigits(rule.onlineCapacity, 'bn')} · ওয়াক-ইন: ${formatDigits(rule.walkInCapacity, 'bn')}`
                            : `Online: ${rule.onlineCapacity} · Walk-in: ${rule.walkInCapacity}`}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditingRule(rule)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Edit3
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden={true}
                          />
                          <span>{locale === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleRuleActive(rule)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <PauseCircle
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden={true}
                          />
                          <span>
                            {rule.active
                              ? locale === 'bn'
                                ? 'স্থগিত'
                                : 'Pause'
                              : locale === 'bn'
                                ? 'চালু করুন'
                                : 'Enable'}
                          </span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Saved One-Off Exceptions List */}
          <section
            data-testid="schedule-exceptions-list"
            className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'সংরক্ষিত বিশেষ তারিখের পরিবর্তন'
                  : 'Saved Date Exceptions'}
              </h2>
              <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                {formatDigits(filteredExceptions.length, locale)}
              </span>
            </div>

            {filteredExceptions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-background p-5 text-center text-sm text-muted-foreground">
                {locale === 'bn'
                  ? 'কোনো বিশেষ তারিখের পরিবর্তন যোগ করা হয়নি।'
                  : 'No one-off date exceptions scheduled.'}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {filteredExceptions.map((ex) => {
                  const chamber = chamberMap.get(ex.chamberId);
                  return (
                    <li
                      key={ex.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-background p-3.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold tabular-nums text-foreground">
                            {formatDateLabel(ex.date, locale)}
                          </span>
                          <span className="text-xs font-medium text-muted-foreground">
                            {chamber?.name[locale] ?? ex.chamberId}
                          </span>
                        </div>
                        {ex.startTime && ex.endTime ? (
                          <p className="text-xs tabular-nums text-foreground">
                            {formatTime12h(ex.startTime, locale)} –{' '}
                            {formatTime12h(ex.endTime, locale)}
                            {ex.onlineCapacity !== undefined ||
                            ex.walkInCapacity !== undefined
                              ? ` · ${
                                  locale === 'bn'
                                    ? `অনলাইন ${formatDigits(ex.onlineCapacity ?? 0, 'bn')} / ওয়াক-ইন ${formatDigits(ex.walkInCapacity ?? 0, 'bn')}`
                                    : `Online ${ex.onlineCapacity ?? 0} / Walk-in ${ex.walkInCapacity ?? 0}`
                                }`
                              : ''}
                          </p>
                        ) : null}
                        {ex.reason ? (
                          <p className="text-xs text-muted-foreground">
                            {ex.reason}
                          </p>
                        ) : null}
                      </div>
                      <ExceptionTypeBadge type={ex.type} locale={locale} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* 30-Day Generated Session Preview */}
      <section
        data-testid="upcoming-sessions-preview"
        className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {locale === 'bn'
                ? 'আগামী ৩০ দিনের সেশন প্রিভিউ'
                : '30-Day Generated Session Preview'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {locale === 'bn'
                ? 'সাপ্তাহিক নিয়ম, বিশেষ তারিখ ও ছুটি বিবেচনা করে স্বয়ংক্রিয়ভাবে তৈরি সেশনসমূহ।'
                : 'Automatically generated sessions combining weekly rules, date exceptions, and leave windows.'}
            </p>
          </div>
          <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold tabular-nums text-foreground">
            {locale === 'bn'
              ? `${formatDigits(filteredSessions.length, 'bn')}টি সেশন`
              : `${filteredSessions.length} session(s)`}
          </span>
        </div>

        {filteredSessions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-background p-6 text-center text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'আগামী ৩০ দিনে কোনো সেশন নির্ধারিত নেই।'
              : 'No upcoming sessions generated for the next 30 days.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-2.5 pr-3">
                    {locale === 'bn' ? 'তারিখ' : 'Date'}
                  </th>
                  <th className="py-2.5 pr-3">
                    {locale === 'bn' ? 'চেম্বার' : 'Chamber'}
                  </th>
                  <th className="py-2.5 pr-3">
                    {locale === 'bn' ? 'সময়' : 'Hours'}
                  </th>
                  <th className="py-2.5 pr-3">
                    {locale === 'bn' ? 'বুকিং / ধারণক্ষমতা' : 'Booked / Cap'}
                  </th>
                  <th className="py-2.5">
                    {locale === 'bn' ? 'অবস্থা' : 'Status'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredSessions.map((session) => {
                  const chamber = chamberMap.get(session.chamberId);
                  return (
                    <tr key={session.id} className="hover:bg-muted/30">
                      <td className="py-3 pr-3 font-medium tabular-nums text-foreground">
                        {formatDateLabel(session.date, locale)}
                      </td>
                      <td className="py-3 pr-3 font-semibold text-foreground">
                        {chamber?.name[locale] ?? session.chamberId}
                      </td>
                      <td className="py-3 pr-3 tabular-nums text-muted-foreground">
                        {formatTime12h(session.startTime, locale)} –{' '}
                        {formatTime12h(session.endTime, locale)}
                      </td>
                      <td className="py-3 pr-3 tabular-nums text-foreground">
                        {formatDigits(session.booked, locale)} /{' '}
                        {formatDigits(session.capacity, locale)}
                        <span className="ml-2 text-xs text-muted-foreground">
                          (
                          {locale === 'bn'
                            ? `অনলাইন ${formatDigits(session.onlineCapacity, 'bn')}, ওয়াক-ইন ${formatDigits(session.walkInCapacity, 'bn')}`
                            : `Online ${session.onlineCapacity}, Walk-in ${session.walkInCapacity}`}
                          )
                        </span>
                      </td>
                      <td className="py-3">
                        <SessionStatusBadge
                          status={session.status}
                          locale={locale}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

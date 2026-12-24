'use client';

import type { ComponentType } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  ClockAlert,
  Info,
  XCircle,
} from 'lucide-react';
import type { BookingMode, Locale, SessionStatus } from '@mychamber/shared';
import { useOptionalI18n } from '@/components/providers/app-providers';
import { getBookingModeLabel } from './formatters';

const MODE_STYLE: Record<
  BookingMode,
  {
    Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    className: string;
  }
> = {
  full: {
    Icon: CheckCircle2,
    className: 'bg-[#E8F5EE] text-[var(--success)] border-[#2E7D4F]/30',
  },
  quota: {
    Icon: CalendarCheck,
    className: 'bg-muted text-primary border-border',
  },
  info_only: {
    Icon: Info,
    className: 'bg-background text-muted-foreground border-border',
  },
};

/**
 * Displays chamber booking mode with icon + localized label (Full Booking / Online Quota / Info Only).
 */
export function BookingModeBadge({
  mode,
  locale,
}: {
  mode: BookingMode;
  locale?: Locale;
}) {
  const i18n = useOptionalI18n();
  const activeLocale = locale ?? i18n?.locale ?? 'en';
  const { Icon, className } = MODE_STYLE[mode];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
      <span>{getBookingModeLabel(mode, activeLocale)}</span>
    </span>
  );
}

const SESSION_STATUS_CONFIG: Record<
  SessionStatus,
  {
    label: Record<Locale, string>;
    Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    className: string;
  }
> = {
  open: {
    label: { en: 'Open', bn: 'খোলা' },
    Icon: CalendarCheck,
    className: 'bg-[#E8F5EE] text-[var(--success)] border-[#2E7D4F]/30',
  },
  paused: {
    label: { en: 'Paused', bn: 'বিরতিতে' },
    Icon: ClockAlert,
    className: 'bg-[var(--warning)] text-[var(--foreground)] border-[#D99B26]',
  },
  cancelled: {
    label: { en: 'Cancelled', bn: 'বাতিল' },
    Icon: XCircle,
    className: 'bg-[#FDECEC] text-[var(--danger)] border-[#B3261E]/30',
  },
  ended: {
    label: { en: 'Ended', bn: 'সমাপ্ত' },
    Icon: CheckCircle2,
    className: 'bg-muted text-muted-foreground border-border',
  },
};

/**
 * Displays session status with color + Lucide icon + localized text.
 */
export function SessionStatusBadge({
  status,
  locale,
}: {
  status: SessionStatus;
  locale?: Locale;
}) {
  const i18n = useOptionalI18n();
  const activeLocale = locale ?? i18n?.locale ?? 'en';
  const { label, Icon, className } = SESSION_STATUS_CONFIG[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
      <span>{label[activeLocale]}</span>
    </span>
  );
}

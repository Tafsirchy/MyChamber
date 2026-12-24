'use client';

import type { ComponentType } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  ClockAlert,
  Stethoscope,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import type { AppointmentStatus, Locale } from '@mychamber/shared';
import { useOptionalI18n } from '@/components/providers/app-providers';

interface StatusVisualConfig {
  label: Record<Locale, string>;
  Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  className: string;
}

const STATUS_CONFIG: Record<AppointmentStatus, StatusVisualConfig> = {
  booked: {
    label: {
      en: 'Booked',
      bn: 'বুকড',
    },
    Icon: CalendarCheck,
    className: 'bg-muted text-primary border-border',
  },
  arrived: {
    label: {
      en: 'Arrived',
      bn: 'উপস্থিত',
    },
    Icon: UserCheck,
    className: 'bg-muted text-foreground border-primary/40',
  },
  in_consultation: {
    label: {
      en: 'In Consultation',
      bn: 'চেম্বারে আছেন',
    },
    Icon: Stethoscope,
    className: 'bg-primary text-primary-foreground border-primary',
  },
  done: {
    label: {
      en: 'Done',
      bn: 'সম্পন্ন',
    },
    Icon: CheckCircle2,
    className: 'bg-[#E8F5EE] text-[var(--success)] border-[#2E7D4F]/30',
  },
  skipped: {
    label: {
      en: 'Skipped',
      bn: 'স্কিপ করা হয়েছে',
    },
    Icon: ClockAlert,
    className:
      'bg-[var(--warning)] text-[var(--foreground)] border-[#D99B26]',
  },
  cancelled: {
    label: {
      en: 'Cancelled',
      bn: 'বাতিল',
    },
    Icon: XCircle,
    className: 'bg-[#FDECEC] text-[var(--danger)] border-[#B3261E]/30',
  },
  no_show: {
    label: {
      en: 'No Show',
      bn: 'অনুপস্থিত',
    },
    Icon: UserX,
    className: 'bg-[#FDECEC] text-[var(--danger)] border-[#B3261E]/30',
  },
};

export interface StatusBadgeProps {
  status: AppointmentStatus;
  locale?: Locale;
  className?: string;
}

/**
 * Accessible appointment status badge pairing color, Lucide icon, and localized text.
 */
export function StatusBadge({ status, locale, className }: StatusBadgeProps) {
  const i18n = useOptionalI18n();
  const activeLocale: Locale = locale ?? i18n?.locale ?? 'en';
  const config = STATUS_CONFIG[status];
  const Icon = config.Icon;

  return (
    <span
      data-status={status}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap ${config.className}${className ? ` ${className}` : ''}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
      {config.label[activeLocale]}
    </span>
  );
}

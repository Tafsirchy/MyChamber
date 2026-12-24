import {
  getDhakaTodayDate,
  type BookingMode,
  type Locale,
  type ScheduleRule,
} from '@mychamber/shared';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

const WEEKDAYS_EN = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
] as const;

const WEEKDAYS_BN = [
  'রবি',
  'সোম',
  'মঙ্গল',
  'বুধ',
  'বৃহঃ',
  'শুক্র',
  'শনি',
] as const;

const WEEK_OCCURRENCE_EN: Record<number, string> = {
  1: '1st',
  2: '2nd',
  3: '3rd',
  4: '4th',
  5: '5th',
};

const WEEK_OCCURRENCE_BN: Record<number, string> = {
  1: '১ম',
  2: '২য়',
  3: '৩য়',
  4: '৪র্থ',
  5: '৫ম',
};

/**
 * Converts ASCII digits in a number or string to Bangla digits when locale is 'bn'.
 */
export function formatDigits(value: number | string, locale: Locale): string {
  const str = String(value);
  if (locale !== 'bn') return str;
  return str.replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

/**
 * Formats a BDT currency amount cleanly with thousand separators in the active locale.
 */
export function formatBdt(amount: number, locale: Locale): string {
  if (amount === 0) {
    return locale === 'bn' ? 'ফ্রি (৳০)' : 'Free (৳0)';
  }
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(amount);
  return `৳${formatDigits(formatted, locale)}`;
}

/**
 * Groups schedule rules that share the same visiting time window so repeated
 * hours (e.g. Sat/Mon/Wed 5:00 PM – 9:00 PM) render cleanly as day chips + one time line.
 */
export function groupScheduleRules(
  rules: ScheduleRule[],
  locale: Locale,
): Array<{ key: string; dayLabels: string[]; timeRange: string }> {
  const buckets = new Map<
    string,
    { key: string; dayLabels: string[]; timeRange: string }
  >();

  for (const rule of rules) {
    const timeKey = `${rule.startTime}-${rule.endTime}`;
    const dayName =
      locale === 'bn'
        ? (WEEKDAYS_BN[rule.weekday] ?? '')
        : (WEEKDAYS_EN[rule.weekday] ?? '');
    const occurrence =
      rule.weekOfMonth === 'all'
        ? ''
        : locale === 'bn'
          ? `${WEEK_OCCURRENCE_BN[rule.weekOfMonth] ?? ''} `
          : `${WEEK_OCCURRENCE_EN[rule.weekOfMonth] ?? ''} `;
    const label = `${occurrence}${dayName}`;

    const existing = buckets.get(timeKey);
    if (existing) {
      if (!existing.dayLabels.includes(label)) {
        existing.dayLabels.push(label);
      }
    } else {
      buckets.set(timeKey, {
        key: timeKey,
        dayLabels: [label],
        timeRange: `${formatTime12h(rule.startTime, locale)} – ${formatTime12h(rule.endTime, locale)}`,
      });
    }
  }

  return Array.from(buckets.values());
}

/**
 * Formats HH:mm 24-hour time into crisp 12-hour patient-friendly text.
 */
export function formatTime12h(hhmm: string, locale: Locale): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr ?? '0', 10);
  const m = Number.parseInt(mStr ?? '0', 10);
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const minuteStr = String(m).padStart(2, '0');
  if (locale === 'bn') {
    const period =
      h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 19 ? 'বিকাল' : 'রাত';
    return `${period} ${formatDigits(hour12, 'bn')}:${formatDigits(minuteStr, 'bn')}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${hour12}:${minuteStr} ${suffix}`;
}

/**
 * Formats a YYYY-MM-DD date string into a localized short date with weekday.
 */
export function formatDateLabel(dateStr: string, locale: Locale): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

/**
 * Returns a localized weekday label (e.g., "Sat" or "1st Fri").
 */
export function formatRuleSchedule(rule: ScheduleRule, locale: Locale): string {
  const dayLabel =
    locale === 'bn'
      ? (WEEKDAYS_BN[rule.weekday] ?? '')
      : (WEEKDAYS_EN[rule.weekday] ?? '');
  const prefix =
    rule.weekOfMonth === 'all'
      ? ''
      : `${
          locale === 'bn'
            ? (WEEK_OCCURRENCE_BN[rule.weekOfMonth] ?? '')
            : (WEEK_OCCURRENCE_EN[rule.weekOfMonth] ?? '')
        } `;
  const timeRange = `${formatTime12h(rule.startTime, locale)} – ${formatTime12h(rule.endTime, locale)}`;
  return `${prefix}${dayLabel} · ${timeRange}`;
}

/**
 * Returns localized labels for chamber booking modes.
 */
export function getBookingModeLabel(mode: BookingMode, locale: Locale): string {
  const labels: Record<BookingMode, Record<Locale, string>> = {
    full: {
      en: 'Full Booking',
      bn: 'সম্পূর্ণ বুকিং',
    },
    quota: {
      en: 'Online Quota',
      bn: 'অনলাইন কোটা',
    },
    info_only: {
      en: 'Info Only',
      bn: 'শুধু তথ্য',
    },
  };
  return labels[mode][locale];
}

/**
 * Formats a Date as YYYY-MM-DD in Asia/Dhaka (UTC+6) to avoid UTC midnight drift.
 */
export { getDhakaTodayDate };

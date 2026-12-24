/**
 * Formats a Date as YYYY-MM-DD in Asia/Dhaka (UTC+6) to prevent UTC midnight drift
 * between 00:00 and 05:59 Bangladesh Standard Time.
 */
export function getDhakaTodayDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

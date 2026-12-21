import { TZDate } from "@date-fns/tz";
import { addDays, format, formatDistanceToNowStrict } from "date-fns";

export function formatMoney(cents: number, currency = "USD", opts: { compact?: boolean } = {}) {
  const value = cents / 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: opts.compact && Math.abs(value) >= 10000 ? "compact" : "standard",
    maximumFractionDigits: value % 1 === 0 || opts.compact ? 0 : 2,
  }).format(value);
}

export function formatPrice(cents: number, currency = "USD") {
  return cents === 0 ? "Free" : formatMoney(cents, currency);
}

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

/** Wraps an instant in a time-zone-aware date so date-fns formats it in `tz`. */
export function inZone(date: string | number | Date, tz: string) {
  return new TZDate(new Date(date).getTime(), tz);
}

export function formatInZone(date: string | number | Date, tz: string, pattern: string) {
  return format(inZone(date, tz), pattern);
}

export function formatTime(date: string | Date, tz: string) {
  return formatInZone(date, tz, "h:mm a");
}

export function formatDate(date: string | Date, tz: string, pattern = "EEE, MMM d") {
  return formatInZone(date, tz, pattern);
}

export function formatDateTime(date: string | Date, tz: string) {
  return formatInZone(date, tz, "EEE, MMM d · h:mm a");
}

export function formatRelativeDay(date: string | Date, tz: string) {
  const day = formatInZone(date, tz, "yyyy-MM-dd");
  const today = TZDate.tz(tz);
  if (day === format(today, "yyyy-MM-dd")) return "Today";
  if (day === format(addDays(today, 1), "yyyy-MM-dd")) return "Tomorrow";
  if (day === format(addDays(today, -1), "yyyy-MM-dd")) return "Yesterday";
  return formatInZone(date, tz, "EEE, MMM d");
}

export function timeAgo(date: string | Date) {
  return formatDistanceToNowStrict(new Date(date), { addSuffix: true });
}

/** Short time-zone label such as "EST" for display next to times. */
export function tzAbbreviation(tz: string, at: Date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(at);
    return parts.find((p) => p.type === "timeZoneName")?.value ?? tz;
  } catch {
    return tz;
  }
}

/** Today's calendar date (yyyy-MM-dd) in a time zone. */
export function todayInZone(tz: string) {
  return format(TZDate.tz(tz), "yyyy-MM-dd");
}

/** UTC instant for the start of a local calendar day in `tz`. */
export function startOfLocalDay(day: string, tz: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new TZDate(y, m - 1, d, 0, 0, 0, tz);
}

export function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export function formatTimeOfDay(time: string) {
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** UTC instant for a local calendar day + wall-clock time (HH:mm) in `tz`. */
export function localDateTime(day: string, time: string, tz: string) {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new TZDate(y, m - 1, d, hh, mm, 0, tz);
}

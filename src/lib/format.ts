import { TZDate } from "@date-fns/tz";
import { addDays, format as dfFormat, formatDistanceToNowStrict, setDefaultOptions } from "date-fns";
import { es } from "date-fns/locale";
import { currencyInfo, NUMBER_LOCALE } from "@/lib/constants";

// Every date-fns call in the app formats in Spanish.
setDefaultOptions({ locale: es, weekStartsOn: 1 });

/** date-fns `format` with the Spanish locale. Use this for anything shown to people. */
export function format(date: Date | number, pattern: string) {
  return dfFormat(date, pattern, { locale: es });
}

/** Upper-cases the first letter ("lunes 21" → "Lunes 21") for headings. */
export function capitalize(text: string) {
  return text.charAt(0).toLocaleUpperCase("es") + text.slice(1);
}

export function formatMoney(cents: number, currency = "USD", opts: { compact?: boolean } = {}) {
  const value = cents / 100;
  const { locale } = currencyInfo(currency);
  const fmt = (o: Intl.NumberFormatOptions) => {
    try {
      return new Intl.NumberFormat(locale, { style: "currency", currency, ...o }).format(value);
    } catch {
      return `${currency} ${value.toLocaleString(NUMBER_LOCALE)}`;
    }
  };
  return fmt({
    notation: opts.compact && Math.abs(value) >= 10000 ? "compact" : "standard",
    maximumFractionDigits: value % 1 === 0 || opts.compact ? 0 : 2,
    minimumFractionDigits: value % 1 === 0 || opts.compact ? 0 : undefined,
  });
}

/** Decimal places a currency uses (0 for CLP, PYG; 2 for most others). */
export function currencyDecimals(currency: string) {
  try {
    return new Intl.NumberFormat("es", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

export function formatPrice(cents: number, currency = "USD") {
  return cents === 0 ? "Gratis" : formatMoney(cents, currency);
}

export function formatNumber(value: number) {
  return value.toLocaleString(NUMBER_LOCALE);
}

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Wraps an instant in a time-zone-aware date so date-fns formats it in `tz`. */
export function inZone(date: string | number | Date, tz: string) {
  return new TZDate(new Date(date).getTime(), tz);
}

/** Europe writes times on a 24-hour clock ("15:30"); the Americas mostly use 12 hours ("3:30 PM"). */
export function uses24h(tz: string | null | undefined) {
  return Boolean(tz && (tz.startsWith("Europe/") || tz.startsWith("Atlantic/")));
}

/** Rewrites 12-hour tokens ("h:mm a", "h a") as 24-hour ones for time zones that use them. */
function clockPattern(pattern: string, tz: string) {
  return uses24h(tz) ? pattern.replace(/\bh:mm( a)?/g, "HH:mm").replace(/\bh a\b/g, "HH:mm") : pattern;
}

export function formatInZone(date: string | number | Date, tz: string, pattern: string) {
  return format(inZone(date, tz), clockPattern(pattern, tz));
}

export function formatTime(date: string | Date, tz: string) {
  return formatInZone(date, tz, "h:mm a");
}

export function formatDate(date: string | Date, tz: string, pattern = "EEE d MMM") {
  return formatInZone(date, tz, pattern);
}

export function formatDateTime(date: string | Date, tz: string) {
  return formatInZone(date, tz, "EEE d MMM · h:mm a");
}

export function formatRelativeDay(date: string | Date, tz: string) {
  const day = formatInZone(date, tz, "yyyy-MM-dd");
  const today = TZDate.tz(tz);
  if (day === format(today, "yyyy-MM-dd")) return "Hoy";
  if (day === format(addDays(today, 1), "yyyy-MM-dd")) return "Mañana";
  if (day === format(addDays(today, -1), "yyyy-MM-dd")) return "Ayer";
  return formatInZone(date, tz, "EEE d MMM");
}

export function timeAgo(date: string | Date) {
  return formatDistanceToNowStrict(new Date(date), { addSuffix: true, locale: es });
}

/** Short time-zone label such as "EST" for display next to times (English abbreviations read better than "GMT-5"). */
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

export function formatTimeOfDay(time: string, tz?: string) {
  const [h, m] = time.split(":").map(Number);
  if (uses24h(tz)) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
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

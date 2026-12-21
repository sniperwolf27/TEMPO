import type { Enums } from "@/lib/supabase/database.types";

export type AppointmentStatus = Enums<"appointment_status">;
export type BusinessStatus = Enums<"business_status">;

export const APPOINTMENT_STATUS: Record<
  AppointmentStatus,
  { label: string; tone: "warning" | "primary" | "success" | "neutral" | "destructive"; dot: string }
> = {
  pending: { label: "Pending", tone: "warning", dot: "bg-warning-solid" },
  confirmed: { label: "Confirmed", tone: "primary", dot: "bg-primary" },
  completed: { label: "Completed", tone: "success", dot: "bg-success-solid" },
  cancelled: { label: "Cancelled", tone: "neutral", dot: "bg-muted-foreground" },
  no_show: { label: "No-show", tone: "destructive", dot: "bg-destructive-solid" },
};

export const APPOINTMENT_STATUSES = Object.keys(APPOINTMENT_STATUS) as AppointmentStatus[];

export const BUSINESS_STATUS: Record<
  BusinessStatus,
  { label: string; tone: "warning" | "primary" | "success" | "neutral" | "destructive" }
> = {
  pending: { label: "Pending review", tone: "warning" },
  active: { label: "Active", tone: "success" },
  suspended: { label: "Suspended", tone: "destructive" },
  deactivated: { label: "Deactivated", tone: "neutral" },
};

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
/** Display order (Monday first). */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
  "America/Toronto",
  "America/Vancouver",
  "America/Mexico_City",
  "America/Bogota",
  "America/Lima",
  "America/Santiago",
  "America/Sao_Paulo",
  "America/Argentina/Buenos_Aires",
  "America/Santo_Domingo",
  "America/Puerto_Rico",
  "Europe/London",
  "Europe/Dublin",
  "Europe/Lisbon",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Amsterdam",
  "Europe/Rome",
  "Europe/Stockholm",
  "Europe/Athens",
  "Africa/Johannesburg",
  "Africa/Lagos",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Australia/Sydney",
  "Pacific/Auckland",
  "UTC",
] as const;

export const CURRENCIES = ["USD", "CAD", "MXN", "EUR", "GBP", "AUD", "BRL", "COP", "DOP", "INR", "JPY", "CHF"] as const;

export const SLOT_INTERVALS = [5, 10, 15, 20, 30, 60] as const;

export const EMPLOYEE_COLORS = [
  "#0071E3",
  "#34C759",
  "#FF9F0A",
  "#AF52DE",
  "#FF2D55",
  "#5AC8FA",
  "#5856D6",
  "#30B0C7",
  "#FF3B30",
  "#A2845E",
] as const;

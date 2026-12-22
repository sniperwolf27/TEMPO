import type { Enums } from "@/lib/database.types";

export type AppointmentStatus = Enums<"appointment_status">;
export type BusinessStatus = Enums<"business_status">;

export const APPOINTMENT_STATUS: Record<
  AppointmentStatus,
  { label: string; tone: "warning" | "primary" | "success" | "neutral" | "destructive"; dot: string }
> = {
  pending: { label: "Pendiente", tone: "warning", dot: "bg-warning-solid" },
  confirmed: { label: "Confirmada", tone: "primary", dot: "bg-primary" },
  completed: { label: "Completada", tone: "success", dot: "bg-success-solid" },
  cancelled: { label: "Cancelada", tone: "neutral", dot: "bg-muted-foreground" },
  no_show: { label: "No asistió", tone: "destructive", dot: "bg-destructive-solid" },
};

export const APPOINTMENT_STATUSES = Object.keys(APPOINTMENT_STATUS) as AppointmentStatus[];

export const BUSINESS_STATUS: Record<
  BusinessStatus,
  { label: string; tone: "warning" | "primary" | "success" | "neutral" | "destructive" }
> = {
  pending: { label: "En revisión", tone: "warning" },
  active: { label: "Activo", tone: "success" },
  suspended: { label: "Suspendido", tone: "destructive" },
  deactivated: { label: "Desactivado", tone: "neutral" },
};

export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"] as const;
export const WEEKDAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;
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

/**
 * Currencies a business can price in. `locale` controls how amounts are
 * written (symbol, separators, decimals) so each currency reads naturally.
 */
export const CURRENCIES = [
  { code: "USD", name: "Dólar estadounidense", locale: "es-US" },
  { code: "MXN", name: "Peso mexicano", locale: "es-MX" },
  { code: "COP", name: "Peso colombiano", locale: "es-CO" },
  { code: "ARS", name: "Peso argentino", locale: "es-AR" },
  { code: "CLP", name: "Peso chileno", locale: "es-CL" },
  { code: "PEN", name: "Sol peruano", locale: "es-PE" },
  { code: "DOP", name: "Peso dominicano", locale: "es-DO" },
  { code: "GTQ", name: "Quetzal guatemalteco", locale: "es-GT" },
  { code: "CRC", name: "Colón costarricense", locale: "es-CR" },
  { code: "HNL", name: "Lempira hondureño", locale: "es-HN" },
  { code: "NIO", name: "Córdoba nicaragüense", locale: "es-NI" },
  { code: "PAB", name: "Balboa panameño", locale: "es-PA" },
  { code: "PYG", name: "Guaraní paraguayo", locale: "es-PY" },
  { code: "UYU", name: "Peso uruguayo", locale: "es-UY" },
  { code: "BOB", name: "Boliviano", locale: "es-BO" },
  { code: "VES", name: "Bolívar venezolano", locale: "es-VE" },
  { code: "EUR", name: "Euro", locale: "es-ES" },
  { code: "CAD", name: "Dólar canadiense", locale: "es-US" },
  { code: "GBP", name: "Libra esterlina", locale: "es-ES" },
  { code: "BRL", name: "Real brasileño", locale: "es-419" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];
export const CURRENCY_CODES = CURRENCIES.map((c) => c.code) as [CurrencyCode, ...CurrencyCode[]];

export function currencyInfo(code: string) {
  return CURRENCIES.find((c) => c.code === code) ?? { code, name: code, locale: "es-419" };
}

/** Locale for plain numbers (counts, percentages). */
export const NUMBER_LOCALE = "es-MX";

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

/**
 * Brand colours a business can pick for its booking page and emails. Each
 * keeps white text readable (≥ 4.5:1) in light mode; `dark` is a lighter shade
 * for dark mode, where buttons use black text.
 */
export const BRAND_COLORS = [
  { name: "Azul", value: "#0066cc", dark: "#599cde" },
  { name: "Índigo", value: "#4f46e5", dark: "#8d87ee" },
  { name: "Violeta", value: "#7e3fbf", dark: "#ab82d5" },
  { name: "Rosa", value: "#c2255c", dark: "#d77195" },
  { name: "Rojo", value: "#c92a2a", dark: "#dc7575" },
  { name: "Terracota", value: "#b4471f", dark: "#ce876d" },
  { name: "Dorado", value: "#8a6100", dark: "#b39859" },
  { name: "Verde", value: "#2b7a3d", dark: "#75a981" },
  { name: "Esmeralda", value: "#0b7a5a", dark: "#60a994" },
  { name: "Turquesa", value: "#0b7285", dark: "#60a3b0" },
  { name: "Grafito", value: "#3a3a3c", dark: "#939394" },
  { name: "Café", value: "#7a4e2d", dark: "#a98c76" },
] as const;

export const BRAND_COLOR_VALUES = BRAND_COLORS.map((c) => c.value) as unknown as [string, ...string[]];

/** CSS variables that re-theme a subtree with a business's brand colour (see `[data-brand]` in globals.css). */
export function brandStyle(color: string | null | undefined): React.CSSProperties | undefined {
  const brand = BRAND_COLORS.find((c) => c.value === color);
  if (!brand) return undefined;
  return { "--brand": brand.value, "--brand-dark": brand.dark } as React.CSSProperties;
}

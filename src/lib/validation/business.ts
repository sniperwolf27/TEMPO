import { BRAND_COLOR_VALUES } from "@/lib/constants";
import { z } from "./zod";

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, "Usa el formato HH:MM");
const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Usa al menos 3 caracteres")
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones simples");

export const createBusinessSchema = z.object({
  name: z.string().trim().min(2, "Introduce el nombre del negocio").max(100),
  slug: slugSchema,
  categoryId: z.uuid("Elige una categoría"),
  tagline: optionalText(140),
  city: optionalText(80),
  country: optionalText(80),
  timezone: z.string().min(1, "Elige una zona horaria"),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Elige una moneda válida"),
});

export const businessProfileSchema = z.object({
  name: z.string().trim().min(2, "Introduce el nombre del negocio").max(100),
  slug: slugSchema,
  categoryId: z.uuid("Elige una categoría"),
  tagline: optionalText(140),
  description: optionalText(4000),
  email: z.email("Introduce un correo válido").optional().or(z.literal("")),
  phone: optionalText(40),
  website: z.url("Introduce una URL completa, por ejemplo https://ejemplo.com").optional().or(z.literal("")),
  addressLine: optionalText(200),
  city: optionalText(80),
  region: optionalText(80),
  postalCode: optionalText(20),
  country: optionalText(80),
  timezone: z.string().min(1),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Elige una moneda válida"),
  brandColor: z.enum(BRAND_COLOR_VALUES).optional().or(z.literal("")),
  whatsapp: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || v.replace(/\D/g, "").length >= 8, "Escribe el número con código de país, p. ej. +52 55 1234 5678")
    .optional(),
  instagram: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, ""))
    .refine((v) => v === "" || /^[A-Za-z0-9._]{1,30}$/.test(v), "Escribe tu usuario, p. ej. @tunegocio")
    .optional(),
});

export const openingHoursSchema = z.object({
  days: z
    .array(
      z
        .object({ weekday: z.number().int().min(0).max(6), open: z.boolean(), opensAt: time, closesAt: time })
        .refine((d) => !d.open || toMinutes(d.opensAt) < toMinutes(d.closesAt), {
          path: ["closesAt"],
          message: "La hora de cierre debe ser posterior a la de apertura",
        }),
    )
    .length(7),
});

export const bookingSettingsSchema = z.object({
  slotIntervalMinutes: z
    .number({ message: "Introduce un número" })
    .refine((v) => [5, 10, 15, 20, 30, 60].includes(v), "Elige un intervalo disponible"),
  minNoticeMinutes: z.number({ message: "Introduce un número" }).int().min(0).max(10080),
  maxAdvanceDays: z.number({ message: "Introduce un número" }).int().min(1).max(365),
  cancellationWindowHours: z.number({ message: "Introduce un número" }).int().min(0).max(720),
  rescheduleWindowHours: z.number({ message: "Introduce un número" }).int().min(0).max(720),
  autoConfirm: z.boolean(),
  allowAnyProfessional: z.boolean(),
  allowGuestBooking: z.boolean(),
  reminderHours: z.number({ message: "Introduce un número" }).int().min(0, "Mínimo 0").max(168, "Máximo 168 horas (7 días)"),
  emailNewBookings: z.boolean(),
  bookingPolicyText: optionalText(2000),
});

export const exceptionSchema = z
  .object({
    employeeId: z.uuid().optional().or(z.literal("")),
    kind: z.enum(["holiday", "time_off", "blocked"]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige una fecha"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige una fecha"),
    allDay: z.boolean(),
    startTime: time.optional().or(z.literal("")),
    endTime: time.optional().or(z.literal("")),
    reason: optionalText(200),
  })
  .refine((v) => v.endDate >= v.startDate, { path: ["endDate"], message: "La fecha final debe ser igual o posterior a la inicial" })
  .refine((v) => v.allDay || (v.startTime && v.endTime), { path: ["endTime"], message: "Introduce la hora de inicio y de fin" })
  .refine(
    (v) => v.allDay || v.startDate !== v.endDate || (v.startTime && v.endTime && toMinutes(v.startTime) < toMinutes(v.endTime)),
    { path: ["endTime"], message: "La hora de fin debe ser posterior a la de inicio" },
  );

export type CreateBusinessInput = z.infer<typeof createBusinessSchema>;
export type BusinessProfileInput = z.infer<typeof businessProfileSchema>;
export type OpeningHoursInput = z.infer<typeof openingHoursSchema>;
export type BookingSettingsInput = z.infer<typeof bookingSettingsSchema>;
export type ExceptionInput = z.infer<typeof exceptionSchema>;
export { toMinutes };

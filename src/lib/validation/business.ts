import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, "Use HH:MM");
const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens");

export const createBusinessSchema = z.object({
  name: z.string().trim().min(2, "Enter your business name").max(100),
  slug: slugSchema,
  categoryId: z.uuid("Choose a category"),
  tagline: optionalText(140),
  city: optionalText(80),
  country: optionalText(80),
  timezone: z.string().min(1, "Choose a time zone"),
  currency: z.string().length(3),
});

export const businessProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter your business name").max(100),
  slug: slugSchema,
  categoryId: z.uuid("Choose a category"),
  tagline: optionalText(140),
  description: optionalText(4000),
  email: z.email("Enter a valid email").optional().or(z.literal("")),
  phone: optionalText(40),
  website: z.url("Enter a full URL, e.g. https://example.com").optional().or(z.literal("")),
  addressLine: optionalText(200),
  city: optionalText(80),
  region: optionalText(80),
  postalCode: optionalText(20),
  country: optionalText(80),
  timezone: z.string().min(1),
  currency: z.string().length(3),
});

export const openingHoursSchema = z.object({
  days: z
    .array(
      z
        .object({ weekday: z.number().int().min(0).max(6), open: z.boolean(), opensAt: time, closesAt: time })
        .refine((d) => !d.open || toMinutes(d.opensAt) < toMinutes(d.closesAt), {
          path: ["closesAt"],
          message: "Closing time must be after opening time",
        }),
    )
    .length(7),
});

export const bookingSettingsSchema = z.object({
  slotIntervalMinutes: z
    .number({ message: "Enter a number" })
    .refine((v) => [5, 10, 15, 20, 30, 60].includes(v), "Choose a supported interval"),
  minNoticeMinutes: z.number({ message: "Enter a number" }).int().min(0).max(10080),
  maxAdvanceDays: z.number({ message: "Enter a number" }).int().min(1).max(365),
  cancellationWindowHours: z.number({ message: "Enter a number" }).int().min(0).max(720),
  rescheduleWindowHours: z.number({ message: "Enter a number" }).int().min(0).max(720),
  autoConfirm: z.boolean(),
  allowAnyProfessional: z.boolean(),
  bookingPolicyText: optionalText(2000),
});

export const exceptionSchema = z
  .object({
    employeeId: z.uuid().optional().or(z.literal("")),
    kind: z.enum(["holiday", "time_off", "blocked"]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
    allDay: z.boolean(),
    startTime: time.optional().or(z.literal("")),
    endTime: time.optional().or(z.literal("")),
    reason: optionalText(200),
  })
  .refine((v) => v.endDate >= v.startDate, { path: ["endDate"], message: "End date must be on or after start date" })
  .refine((v) => v.allDay || (v.startTime && v.endTime), { path: ["endTime"], message: "Enter start and end times" })
  .refine(
    (v) => v.allDay || v.startDate !== v.endDate || (v.startTime && v.endTime && toMinutes(v.startTime) < toMinutes(v.endTime)),
    { path: ["endTime"], message: "End time must be after start time" },
  );

export type CreateBusinessInput = z.infer<typeof createBusinessSchema>;
export type BusinessProfileInput = z.infer<typeof businessProfileSchema>;
export type OpeningHoursInput = z.infer<typeof openingHoursSchema>;
export type BookingSettingsInput = z.infer<typeof bookingSettingsSchema>;
export type ExceptionInput = z.infer<typeof exceptionSchema>;
export { toMinutes };

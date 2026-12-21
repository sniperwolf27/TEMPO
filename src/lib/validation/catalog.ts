import { z } from "zod";
import { toMinutes } from "./business";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, "Use HH:MM");

export const serviceSchema = z.object({
  name: z.string().trim().min(2, "Enter a service name").max(100),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  category: z.string().trim().max(60).optional().or(z.literal("")),
  price: z.number({ message: "Enter a price" }).min(0, "Price can't be negative").max(100000),
  durationMinutes: z.number({ message: "Enter a number" }).int().min(5, "At least 5 minutes").max(720, "At most 12 hours"),
  bufferMinutes: z.number({ message: "Enter a number" }).int().min(0).max(240),
  isActive: z.boolean(),
  employeeIds: z.array(z.uuid()),
});

const scheduleDay = z
  .object({
    weekday: z.number().int().min(0).max(6),
    working: z.boolean(),
    startTime: time,
    endTime: time,
    hasBreak: z.boolean(),
    breakStart: time.optional().or(z.literal("")),
    breakEnd: time.optional().or(z.literal("")),
  })
  .superRefine((d, ctx) => {
    if (!d.working) return;
    if (toMinutes(d.startTime) >= toMinutes(d.endTime)) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "End must be after start" });
    }
    if (d.hasBreak) {
      if (!d.breakStart || !d.breakEnd) {
        ctx.addIssue({ code: "custom", path: ["breakEnd"], message: "Enter break times" });
        return;
      }
      const bs = toMinutes(d.breakStart);
      const be = toMinutes(d.breakEnd);
      if (bs >= be || bs < toMinutes(d.startTime) || be > toMinutes(d.endTime)) {
        ctx.addIssue({ code: "custom", path: ["breakEnd"], message: "Break must fall within working hours" });
      }
    }
  });

export const employeeSchema = z.object({
  fullName: z.string().trim().min(2, "Enter a name").max(100),
  title: z.string().trim().max(100).optional().or(z.literal("")),
  bio: z.string().trim().max(1000).optional().or(z.literal("")),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  isActive: z.boolean(),
  avatarUrl: z.string().url().optional().or(z.literal("")).nullable(),
  serviceIds: z.array(z.uuid()),
  schedule: z.array(scheduleDay).length(7),
});

export const customerSchema = z.object({
  fullName: z.string().trim().min(1, "Enter a name").max(120),
  email: z.email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  notes: z.string().trim().max(4000).optional().or(z.literal("")),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens"),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  icon: z.string().min(1),
  sortOrder: z.number({ message: "Enter a number" }).int().min(0).max(999),
  isActive: z.boolean(),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  timezone: z.string().min(1),
  avatarUrl: z.string().url().optional().or(z.literal("")).nullable(),
});

export type ServiceInput = z.infer<typeof serviceSchema>;
export type EmployeeInput = z.infer<typeof employeeSchema>;
export type CustomerInput = z.infer<typeof customerSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type ProfileInput = z.infer<typeof profileSchema>;

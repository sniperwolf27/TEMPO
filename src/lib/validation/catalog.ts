import { z } from "./zod";
import { toMinutes } from "./business";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, "Usa el formato HH:MM");

export const serviceSchema = z.object({
  name: z.string().trim().min(2, "Introduce el nombre del servicio").max(100),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  category: z.string().trim().max(60).optional().or(z.literal("")),
  price: z.number({ message: "Introduce un precio" }).min(0, "El precio no puede ser negativo").max(10_000_000, "El precio máximo es 10.000.000"),
  durationMinutes: z.number({ message: "Introduce un número" }).int().min(5, "Mínimo 5 minutos").max(720, "Máximo 12 horas"),
  bufferMinutes: z.number({ message: "Introduce un número" }).int().min(0).max(240),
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
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "El fin debe ser posterior al inicio" });
    }
    if (d.hasBreak) {
      if (!d.breakStart || !d.breakEnd) {
        ctx.addIssue({ code: "custom", path: ["breakEnd"], message: "Introduce el horario del descanso" });
        return;
      }
      const bs = toMinutes(d.breakStart);
      const be = toMinutes(d.breakEnd);
      if (bs >= be || bs < toMinutes(d.startTime) || be > toMinutes(d.endTime)) {
        ctx.addIssue({ code: "custom", path: ["breakEnd"], message: "El descanso debe estar dentro del horario laboral" });
      }
    }
  });

export const employeeSchema = z.object({
  fullName: z.string().trim().min(2, "Introduce un nombre").max(100),
  title: z.string().trim().max(100).optional().or(z.literal("")),
  bio: z.string().trim().max(1000).optional().or(z.literal("")),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  isActive: z.boolean(),
  avatarUrl: z.string().url().optional().or(z.literal("")).nullable(),
  serviceIds: z.array(z.uuid()),
  schedule: z.array(scheduleDay).length(7),
});

export const customerSchema = z.object({
  fullName: z.string().trim().min(1, "Introduce un nombre").max(120),
  email: z.email("Introduce un correo válido").optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  notes: z.string().trim().max(4000).optional().or(z.literal("")),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones"),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  icon: z.string().min(1),
  sortOrder: z.number({ message: "Introduce un número" }).int().min(0).max(999),
  isActive: z.boolean(),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Introduce tu nombre").max(120),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  timezone: z.string().min(1),
  avatarUrl: z.string().url().optional().or(z.literal("")).nullable(),
});

export type ServiceInput = z.infer<typeof serviceSchema>;
export type EmployeeInput = z.infer<typeof employeeSchema>;
export type CustomerInput = z.infer<typeof customerSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type ProfileInput = z.infer<typeof profileSchema>;

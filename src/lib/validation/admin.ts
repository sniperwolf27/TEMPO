import { z } from "./zod";

export const businessStatusSchema = z.object({
  businessId: z.uuid(),
  status: z.enum(["pending", "active", "suspended", "deactivated"]),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
});

export const userUpdateSchema = z.object({
  userId: z.uuid(),
  role: z.enum(["customer", "business_owner", "admin"]),
  isActive: z.boolean(),
});

export const platformSettingsSchema = z.object({
  platformName: z.string().trim().min(2, "Introduce un nombre").max(60),
  supportEmail: z.email("Introduce un correo válido"),
  allowBusinessSignup: z.boolean(),
  requireBusinessApproval: z.boolean(),
  defaultTimezone: z.string().min(1),
  defaultCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Elige una moneda válida"),
  planPrice: z.string().trim().max(40),
  planPeriod: z.string().trim().max(40),
  planNote: z.string().trim().max(200),
  salesWhatsapp: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || v.replace(/\D/g, "").length >= 8, "Escribe el número con código de país, p. ej. +1 809 555 1234"),
});

export type PlatformSettingsInput = z.infer<typeof platformSettingsSchema>;

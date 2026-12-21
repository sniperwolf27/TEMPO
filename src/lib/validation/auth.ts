import { z } from "./zod";

export const emailSchema = z.email("Introduce un correo electrónico válido").trim().toLowerCase().max(254);

export const passwordSchema = z
  .string()
  .min(8, "Usa al menos 8 caracteres")
  .max(72, "Usa como máximo 72 caracteres")
  .regex(/[A-Za-z]/, "Incluye al menos una letra")
  .regex(/[0-9]/, "Incluye al menos un número");

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Introduce tu contraseña"),
  next: z.string().optional(),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Introduce tu nombre completo").max(120),
  email: emailSchema,
  password: passwordSchema,
  accountType: z.enum(["customer", "business"]),
  timezone: z.string().max(64).optional(),
  next: z.string().optional(),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ token: z.string().min(20, "El enlace no es válido"), password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Las contraseñas no coinciden" });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

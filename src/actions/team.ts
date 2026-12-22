"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { assertManager, db } from "@/lib/auth";
import { emailConfigured, emailLayout, sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { attempt, fail, type ActionResult } from "@/lib/errors";
import { z } from "@/lib/validation/zod";

const inviteSchema = z.object({
  email: z.email("Introduce un correo válido").trim().toLowerCase(),
  role: z.enum(["manager", "staff"]),
});

const ROLE_TEXT = { manager: "gerente (puede cambiar ajustes, servicios y equipo)", staff: "equipo (ve y gestiona las citas)" };

/** Invites someone to the business dashboard by email. */
export async function inviteMember(businessId: string, input: z.input<typeof inviteSchema>): Promise<ActionResult<{ link: string }>> {
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa el correo.", z.flattenError(parsed.error).fieldErrors);
  const ctx = await assertManager(businessId);
  if (!ctx) return fail("Solo el dueño o un gerente puede invitar.");
  const { email, role } = parsed.data;
  const result = await attempt(() =>
    db((tx) => tx<{ token: string }[]>`select public.create_business_invitation(${businessId}, ${email}, ${role}::public.member_role) as token`),
  );
  if (!result.ok) return result.result;
  const link = `${env.siteUrl}/invitacion/${result.value[0].token}`;
  const business = ctx.membership.business.name;

  let message = `Invitación creada. Comparte el enlace con ${email}.`;
  if (emailConfigured()) {
    try {
      await sendEmail({
        to: email,
        subject: `${ctx.profile.full_name || "Te"} te invita a ${business} en Tempo`,
        text: `Te invitaron a unirte a ${business} como ${ROLE_TEXT[role]}. Acepta aquí (caduca en 14 días): ${link}`,
        html: emailLayout({
          title: `Únete a ${business}`,
          body: `${ctx.profile.full_name || "El dueño"} te invitó a unirte a ${business} en Tempo como ${ROLE_TEXT[role]}.`,
          cta: "Aceptar invitación",
          href: link,
          note: "Si no tienes cuenta, podrás crearla con este correo. La invitación caduca en 14 días.",
        }),
        replyTo: ctx.profile.email,
      });
      message = `Invitación enviada a ${email}.`;
    } catch (error) {
      console.error("[team] invitation email failed", error);
      message = `No pudimos enviar el correo. Comparte el enlace con ${email}.`;
    }
  }
  refresh();
  return { ok: true, data: { link }, message };
}

export async function cancelInvitation(businessId: string, invitationId: string): Promise<ActionResult> {
  if (!(await assertManager(businessId))) return fail("Solo el dueño o un gerente puede hacer eso.");
  const result = await attempt(() =>
    db((tx) => tx`delete from public.business_invitations where id = ${invitationId} and business_id = ${businessId}`),
  );
  if (!result.ok) return result.result;
  refresh();
  return { ok: true, message: "Invitación cancelada." };
}

export async function removeMember(businessId: string, userId: string): Promise<ActionResult> {
  if (!(await assertManager(businessId))) return fail("Solo el dueño o un gerente puede hacer eso.");
  const result = await attempt(() => db((tx) => tx`select public.remove_business_member(${businessId}, ${userId})`));
  if (!result.ok) return result.result;
  refresh();
  return { ok: true, message: "Acceso retirado." };
}

export async function acceptInvitation(token: string): Promise<ActionResult> {
  if (!/^[0-9a-f]{48}$/.test(token)) return fail("La invitación no es válida.");
  const result = await attempt(() => db((tx) => tx<{ id: string }[]>`select public.accept_business_invitation(${token}) as id`));
  if (!result.ok) return result.result;
  redirect("/dashboard");
}

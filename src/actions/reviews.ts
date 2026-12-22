"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/auth";
import { asUser } from "@/lib/db";
import { attempt, fail, type ActionResult } from "@/lib/errors";

const TOKEN = /^[0-9a-f]{48}$/;

/** A customer rates a completed appointment through its private link. */
export async function submitReview(token: string, rating: number, comment: string): Promise<ActionResult> {
  if (!TOKEN.test(token)) return fail("El enlace no es válido.");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Elige de 1 a 5 estrellas.");
  const text = String(comment ?? "").trim().slice(0, 1000);
  const result = await attempt(() => asUser(null, (tx) => tx`select public.guest_submit_review(${token}, ${rating}, ${text})`));
  if (!result.ok) return result.result;
  refresh();
  return { ok: true, message: "¡Gracias por tu opinión!" };
}

/** Platform admins hide or show a review (moderation). */
export async function setReviewHidden(reviewId: string, hidden: boolean): Promise<ActionResult> {
  if (!/^[0-9a-f-]{36}$/.test(reviewId)) return fail("Reseña no válida.");
  const result = await attempt(() =>
    db((tx) => tx`update public.reviews set is_hidden = ${hidden} where id = ${reviewId} returning id`),
  );
  if (!result.ok) return result.result;
  if (!result.value.length) return fail("Solo los administradores pueden moderar reseñas.");
  refresh();
  return { ok: true, message: hidden ? "Reseña oculta." : "Reseña visible." };
}

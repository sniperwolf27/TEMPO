import type { PostgrestError } from "@supabase/supabase-js";

export type FieldErrors = Record<string, string[] | undefined>;

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: FieldErrors; code?: string };

/** Error codes raised deliberately by our SQL functions carry user-facing text. */
const USER_FACING_CODES = new Set(["P0001", "P0002", "28000", "22023", "22001"]);

/** Translate a database error into a message that is safe and useful to show. */
export function dbErrorMessage(error: Pick<PostgrestError, "code" | "message" | "hint"> | null | undefined) {
  if (!error) return "Something went wrong. Please try again.";
  if (error.code && USER_FACING_CODES.has(error.code)) return error.message;
  switch (error.code) {
    case "42501":
      return error.message?.startsWith("new row violates") || error.message?.includes("permission denied")
        ? "You don't have permission to do that."
        : error.message;
    case "23505":
      if (error.hint === "slug_taken") return error.message;
      return "That already exists. Please use a different value.";
    case "23503":
      return "This item is linked to other records and can't be changed that way.";
    case "23514":
      return "Some values are outside the allowed range.";
    case "PGRST116":
      return "We couldn't find that item.";
    default:
      console.error("[db]", error.code, error.message);
      return "Something went wrong. Please try again.";
  }
}

export function fail(error: string, fieldErrors?: FieldErrors, code?: string): ActionResult<never> {
  return { ok: false, error, fieldErrors, code };
}

export function dbFail(error: Pick<PostgrestError, "code" | "message" | "hint">): ActionResult<never> {
  return { ok: false, error: dbErrorMessage(error), code: error.hint ?? error.code };
}

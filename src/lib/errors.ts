type DbErrorLike = { code?: string; message?: string; hint?: string };

export type FieldErrors = Record<string, string[] | undefined>;

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: FieldErrors; code?: string };

/** Error codes raised deliberately by our SQL functions carry user-facing text. */
const USER_FACING_CODES = new Set(["P0001", "P0002", "28000", "22023", "22001"]);

/** Translate a database error into a message that is safe and useful to show. */
export function dbErrorMessage(raw: unknown) {
  const error = (raw && typeof raw === "object" ? raw : null) as DbErrorLike | null;
  if (!error) return "Algo salió mal. Inténtalo de nuevo.";
  if (error.code && USER_FACING_CODES.has(error.code)) return error.message ?? "Algo salió mal. Inténtalo de nuevo.";
  switch (error.code) {
    case "42501":
      return error.message?.startsWith("new row violates") || error.message?.includes("permission denied")
        ? "No tienes permiso para hacer eso."
        : (error.message ?? "No tienes permiso para hacer eso.");
    case "23505":
      if (error.hint === "slug_taken" && error.message) return error.message;
      return "Eso ya existe. Usa un valor diferente.";
    case "23503":
      return "Este elemento está vinculado a otros registros y no se puede cambiar así.";
    case "23514":
      return "Algunos valores están fuera del rango permitido.";
    case "PGRST116":
      return "No encontramos ese elemento.";
    default:
      console.error("[db]", error.code, error.message);
      return "Algo salió mal. Inténtalo de nuevo.";
  }
}

export function fail(error: string, fieldErrors?: FieldErrors, code?: string): ActionResult<never> {
  return { ok: false, error, fieldErrors, code };
}

export function dbFail(raw: unknown): ActionResult<never> {
  const error = (raw && typeof raw === "object" ? raw : {}) as DbErrorLike;
  return { ok: false, error: dbErrorMessage(raw), code: error.hint || error.code };
}

/**
 * Run a database operation for a server action and turn failures into an
 * ActionResult. Errors that are not database errors are re-thrown (e.g.
 * Next.js redirects).
 */
export async function attempt<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; result: ActionResult<never> }> {
  try {
    return { ok: true, value: await fn() };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && typeof (error as DbErrorLike).code === "string" && "severity" in error) {
      return { ok: false, result: dbFail(error) };
    }
    throw error;
  }
}

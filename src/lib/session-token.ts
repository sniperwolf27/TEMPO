import { jwtVerify, SignJWT } from "jose";

/**
 * Signed session tokens (HS256). Kept free of Next.js request APIs so the
 * proxy can verify them too.
 */
export const SESSION_COOKIE = "tempo_session";
export const SESSION_DAYS = 30;

let warned = false;
function secret() {
  const value = process.env.AUTH_SECRET;
  if (value && value.length >= 32) return new TextEncoder().encode(value);
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET debe tener al menos 32 caracteres. Genera uno con: openssl rand -base64 32");
  }
  if (!warned) {
    console.warn("[auth] AUTH_SECRET no está definida; usando un secreto de desarrollo. Define AUTH_SECRET antes de desplegar.");
    warned = true;
  }
  return new TextEncoder().encode("tempo-development-secret-do-not-use-in-production");
}

export async function signSession(userId: string) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

/** The user id in a valid, unexpired token, or null. */
export async function verifySession(token: string | undefined | null) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" && /^[0-9a-f-]{36}$/i.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}

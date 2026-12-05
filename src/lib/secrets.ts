/**
 * Signing secrets (session cookies, QR handoffs). In development and tests a fixed dev value is fine;
 * in production a missing, short or dev-placeholder secret would let anyone forge logins, so the app
 * refuses to sign or verify with it instead of falling back silently.
 */
export function signingSecret(name: "SESSION_SECRET" | "QR_SECRET", devFallback: string): string {
  const v = process.env[name];
  if (process.env.NODE_ENV !== "production") return v || devFallback;
  if (!v || v.length < 32 || v.startsWith("dev-only")) {
    throw new Error(`${name} must be set to a long random value in production (at least 32 characters).`);
  }
  return v;
}

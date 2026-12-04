/**
 * Outgoing email. With RESEND_API_KEY set, mail goes out through Resend (EMAIL_FROM is the
 * sender). Without it, the app is in "email demo mode" — only allowed outside production or when
 * DEMO_MODE=true — and verification codes are shown on screen instead of emailed.
 */
export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY);
}

export function emailDemoMode() {
  return !emailConfigured() && (process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "true");
}

export async function sendEmail(to: string, subject: string, text: string): Promise<{ delivered: boolean }> {
  if (!emailConfigured()) {
    if (!emailDemoMode()) throw new Error("Email is not configured on this server (set RESEND_API_KEY)");
    console.log(`[email demo] to=${to} subject="${subject}"`);
    return { delivered: false };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || "Piggyback <no-reply@piggybackdeliveryapp.com>", to, subject, text }),
  });
  if (!res.ok) throw new Error(`Could not send email (${res.status})`);
  return { delivered: true };
}

import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { payoutsProvider } from "@/lib/payments/payouts";
import { audit } from "@/lib/audit";

/** Stripe Connect onboarding sends the member back here. Stripe keeps the identity/bank details. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (path: string) => NextResponse.redirect(new URL(path, process.env.PUBLIC_URL || url.origin));
  const user = await currentUser();
  if (!user) return back("/login");
  if (!user.stripeAccountId) return back("/wallet/connect");
  const st = await payoutsProvider().accountStatus(user.stripeAccountId);
  await db.user.update({
    where: { id: user.id },
    data: { payoutsEnabled: st.payoutsEnabled, payoutLabel: st.label, instantPayoutsEnabled: st.instantEligible, ...(st.payoutsEnabled ? { paymentConnectedAt: new Date() } : {}) },
  });
  await audit("PAYOUT_SETUP", { userId: user.id, detail: st.payoutsEnabled ? `Payouts to ${st.label ?? "bank"}` : "Onboarding not finished" });
  return back(st.payoutsEnabled ? "/wallet?connected=1" : "/wallet/connect?error=payout");
}

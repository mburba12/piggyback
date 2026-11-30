import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { payments } from "@/lib/payments/provider";
import { audit } from "@/lib/audit";

/** Stripe sends the member back here after the Payment Element saves a card or bank. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (path: string) => NextResponse.redirect(new URL(path, process.env.PUBLIC_URL || url.origin));
  const user = await currentUser();
  if (!user) return back("/login");
  const setupIntent = url.searchParams.get("setup_intent");
  if (!setupIntent || !user.stripeCustomerId) return back("/wallet/connect?error=setup");
  try {
    const m = await payments().finishSetup(setupIntent, user.stripeCustomerId);
    await db.user.update({
      where: { id: user.id },
      data: { paymentMethodId: m.paymentMethodId, paymentMethodType: m.type, paymentMethodLabel: m.label, paymentConnectedAt: new Date() },
    });
    await audit("PAYMENT_METHOD_SETUP", { userId: user.id, detail: m.label });
    return back("/wallet/connect?saved=1");
  } catch {
    return back("/wallet/connect?error=setup");
  }
}

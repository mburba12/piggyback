import { db } from "@/lib/db";

let n = 0;

/** Simulated Stripe IDs only (never card or bank numbers) — makes the user a Verified Member. */
export const connected = () => {
  n++;
  return {
    emailVerified: true,
    stripeCustomerId: `cus_sim_t${n}`,
    paymentMethodId: `pm_sim_t${n}`,
    paymentMethodType: "CARD",
    paymentMethodLabel: "Visa debit •••• 4242",
    stripeAccountId: `acct_sim_t${n}`,
    payoutsEnabled: true,
    payoutLabel: "Test Bank •••• 6789",
    instantPayoutsEnabled: true,
    paymentConnectedAt: new Date(Date.now() - 7 * 86_400_000),
  };
};

export async function testCommunity(name = "Test U") {
  return db.community.create({
    data: { name, slug: `${name.toLowerCase().replace(/\W+/g, "-")}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, subgroups: { create: [{ name: "General" }] } },
    include: { subgroups: true },
  });
}

/** A member of `c`. Verified + payment connected unless `browser` is set. */
export async function testMember(c: Awaited<ReturnType<typeof testCommunity>>, name: string, opts: { browser?: boolean } = {}) {
  return db.user.create({
    data: {
      name,
      email: `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.edu`,
      passwordHash: "x",
      ...(opts.browser ? { emailVerified: true } : connected()),
      membership: { create: { communityId: c.id, subgroupId: c.subgroups[0].id } },
    },
  });
}

import Link from "next/link";
import { TabBar } from "@/components/TabBar";
import { ShrinkImages } from "@/components/ShrinkImages";
import { NativePush } from "@/components/NativePush";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { accountType } from "@/lib/account";

export const dynamic = "force-dynamic";

/** Phone: one column with a bottom tab bar. Computer (≥900px): left sidebar + wider content. */
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
  const unread = await db.notification.count({ where: { userId: me.id, read: false } });
  const browser = accountType(me) === "BROWSER";
  return (
    <div className="shell">
      <ShrinkImages />
      <NativePush />
      <TabBar unread={unread} name={me.name} community={me.membership.community.name} isAdmin={me.role === "ADMIN"} />
      <div className="app">
        {browser && (
          <Link href="/wallet/connect" className="browser-banner">
            <b>You&apos;re browsing.</b> Connect a payment account to order and run trips ›
          </Link>
        )}
        {children}
      </div>
    </div>
  );
}

import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { formatCents } from "@/lib/pricing";
import { balances } from "@/lib/wallet";
import { accountType } from "@/lib/account";
import { ProfileView } from "@/components/ProfileView";
import { logoutAction } from "@/lib/actions/account";

export default async function MyProfile() {
  const me = await requireMember();
  const b = await balances(me.id);
  const browser = accountType(me) === "BROWSER";
  return (
    <div className="screen">
      <ProfileView userId={me.id} />
      <Link href="/wallet" className="card tap row between" style={{ display: "flex" }}>
        <div>
          <b>Earnings</b>
          <div className="muted">{formatCents(b.availableCents)} available · {formatCents(b.pendingCents)} pending</div>
        </div>
        <span className="muted">›</span>
      </Link>
      {browser && (
        <Link href="/wallet/connect" className="card tap" style={{ display: "block" }}>
          <b>Connect your payment account</b>
          <div className="muted">Needed to order, run trips and get paid.</div>
        </Link>
      )}
      <div className="stack" style={{ marginTop: 16 }}>
        <Link href="/groups" className="btn secondary">👥 My groups</Link>
        <Link href="/settings" className="btn secondary">⚙️ Settings & security</Link>
        <Link href="/onboarding" className="btn secondary">Change school or residence hall</Link>
        {me.role === "ADMIN" && <Link href="/admin" className="btn secondary">Admin dashboard</Link>}
        <form action={logoutAction}><button className="btn ghost">Sign out</button></form>
      </div>
      <p className="muted" style={{ textAlign: "center", marginTop: 16 }}>Tip: add Piggyback to your home screen from your browser&apos;s share menu.</p>
    </div>
  );
}

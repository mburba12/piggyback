import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const NAV = [
  ["Overview", "/admin"],
  ["Review queue", "/admin/review"],
  ["Users", "/admin/users"],
  ["Communities", "/admin/communities"],
  ["Trips", "/admin/trips"],
  ["Requests", "/admin/requests"],
  ["Orders & payments", "/admin/orders"],
  ["Payouts", "/admin/payouts"],
  ["Virtual cards", "/admin/cards"],
  ["Ratings", "/admin/ratings"],
  ["Reports", "/admin/reports"],
  ["Disputes", "/admin/disputes"],
  ["Audit log", "/admin/audit"],
  ["Backups", "/admin/backups"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const [flags, payouts, chargebacks] = await Promise.all([
    db.fraudFlag.count({ where: { status: "OPEN" } }),
    db.payout.count({ where: { status: "PENDING_REVIEW" } }),
    db.chargeback.count({ where: { status: "OPEN" } }),
  ]);
  const queue = flags + payouts + chargebacks;
  return (
    <div className="admin">
      <aside>
        <div style={{ padding: "0 12px 12px" }}>
          <b>🛍️ Piggyback Admin</b>
          <div className="muted" style={{ fontSize: 12 }}>{admin.email}</div>
        </div>
        {NAV.map(([label, href]) => (
          <Link key={href} href={href}>
            {label}
            {href === "/admin/review" && queue > 0 && <span className="pill warn" style={{ marginLeft: 6 }}>{queue}</span>}
          </Link>
        ))}
        <Link href="/" style={{ marginTop: 12 }}>← Member app</Link>
      </aside>
      <main>{children}</main>
    </div>
  );
}

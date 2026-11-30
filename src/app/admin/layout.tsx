import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const NAV = [
  ["Overview", "/admin"],
  ["Users", "/admin/users"],
  ["Communities", "/admin/communities"],
  ["Trips", "/admin/trips"],
  ["Requests", "/admin/requests"],
  ["Orders & payments", "/admin/orders"],
  ["Virtual cards", "/admin/cards"],
  ["Ratings", "/admin/ratings"],
  ["Reports", "/admin/reports"],
  ["Disputes", "/admin/disputes"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="admin">
      <aside>
        <div style={{ padding: "0 12px 12px" }}>
          <b>🛍️ Piggyback Admin</b>
          <div className="muted" style={{ fontSize: 12 }}>{admin.email}</div>
        </div>
        {NAV.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
        <Link href="/" style={{ marginTop: 12 }}>← Member app</Link>
      </aside>
      <main>{children}</main>
    </div>
  );
}

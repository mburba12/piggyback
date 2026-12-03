import { requireAdmin } from "@/lib/auth";
import { AdminTerminal } from "@/components/AdminTerminal";

export default async function ConsolePage() {
  const admin = await requireAdmin();
  return (
    <>
      <h1>Terminal</h1>
      <p className="muted" style={{ marginBottom: 12 }}>Fixed admin commands only. Every command is written to the audit log; money and account actions need <code>--confirm</code>.</p>
      <AdminTerminal who={admin.username ?? admin.email.split("@")[0]} />
    </>
  );
}

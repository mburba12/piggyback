import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/ActionForm";
import { createGroupAction } from "@/lib/actions/groups";

export default async function NewGroupPage() {
  const me = await requireMember();
  return (
    <div className="screen">
      <Link href="/groups" className="back">‹ Groups</Link>
      <h1>New group</h1>
      <p className="muted" style={{ marginBottom: 12 }}>Groups are inside {me.membership.community.name}. You&apos;ll get an invite link to send to people.</p>
      <ActionForm action={createGroupAction}>
        <label className="field"><span>Group name</span><input name="name" placeholder="e.g. Chapman 3rd Floor" minLength={2} maxLength={60} required /></label>
        <label className="field"><span>Description (optional)</span><input name="description" maxLength={300} placeholder="Who it's for, what you use it for" /></label>
        <span className="muted" style={{ fontSize: 14, fontWeight: 600 }}>Who can join?</span>
        <div className="stack" style={{ margin: "6px 0 14px" }}>
          <label className="card row" style={{ alignItems: "flex-start", gap: 10, margin: 0, cursor: "pointer" }}>
            <input type="radio" name="visibility" value="PUBLIC" defaultChecked style={{ marginTop: 4 }} />
            <span><b>👥 Public</b><br /><span className="muted">Anyone in {me.membership.community.name} can find it in Groups and join. You can also send the invite link.</span></span>
          </label>
          <label className="card row" style={{ alignItems: "flex-start", gap: 10, margin: 0, cursor: "pointer" }}>
            <input type="radio" name="visibility" value="PRIVATE" style={{ marginTop: 4 }} />
            <span><b>🔒 Private</b><br /><span className="muted">Hidden from the group list. People can only join with your invite link.</span></span>
          </label>
        </div>
        <Submit pendingText="Creating…">Create group</Submit>
      </ActionForm>
      <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>You can switch between public and private any time.</p>
    </div>
  );
}

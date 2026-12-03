import { db } from "@/lib/db";
import { COMMUNITY_KINDS } from "@/lib/constants";
import { ActionForm, Submit } from "@/components/ActionForm";
import { addSubgroupAction, createCommunityAction, toggleCommunityAction } from "@/lib/actions/admin";

/** 40k+ communities (every US ZIP) — so this page searches, and by default lists schools/places and anything with members, 50 at a time. */
export default async function AdminCommunities({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const ci = (v: string) => ({ contains: v, mode: "insensitive" as const });
  const [total, zipCount] = await Promise.all([db.community.count(), db.community.count({ where: { slug: { startsWith: "zip-" } } })]);
  const communities = await db.community.findMany({
    where: q
      ? { OR: [{ name: ci(q) }, { city: ci(q) }, { zipCode: { startsWith: q } }] }
      : { OR: [{ slug: { not: { startsWith: "zip-" } } }, { memberships: { some: {} } }] },
    take: 50,
    include: { subgroups: { include: { _count: { select: { memberships: true } } }, orderBy: { name: "asc" } }, _count: { select: { memberships: true } }, groups: { include: { owner: true, _count: { select: { members: true } } }, orderBy: { name: "asc" } } },
    orderBy: [{ memberships: { _count: "desc" } }, { name: "asc" }],
  });
  return (
    <>
      <h1>Communities</h1>
      <p className="muted">{total.toLocaleString()} communities ({zipCount.toLocaleString()} ZIP areas). Showing {q ? `matches for “${q}”` : "schools, places and anything with members"} — up to 50.</p>
      <form className="inline-form" style={{ margin: "8px 0 12px" }}>
        <input name="q" defaultValue={q} placeholder="Search name, city or ZIP" />
        <button className="btn sm">Search</button>
      </form>
      <div className="card" style={{ maxWidth: 640, margin: "12px 0 20px" }}>
        <h3>New community</h3>
        <ActionForm action={createCommunityAction}>
          <div className="grid2" style={{ marginTop: 8 }}>
            <label className="field"><span>Name</span><input name="name" placeholder="Purdue University" required /></label>
            <label className="field"><span>Type</span><select name="kind">{COMMUNITY_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
            <label className="field"><span>Verified email domain</span><input name="emailDomain" placeholder="purdue.edu" /></label>
            <label className="field"><span>City</span><input name="city" placeholder="West Lafayette, IN" /></label>
          </div>
          <label className="field"><span>Areas — halls, buildings, streets (comma-separated)</span><input name="subgroups" placeholder="Cary Quad, Earhart Hall, Off Campus" /></label>
          <Submit className="btn sm">Create community</Submit>
        </ActionForm>
      </div>
      {communities.map((c) => (
        <div key={c.id} className="card" style={{ maxWidth: 860 }}>
          <div className="row between">
            <div>
              <h3>{c.name} {!c.active && <span className="pill bad">inactive</span>}</h3>
              <div className="muted">{c.kind.toLowerCase()} · {c.city ?? "—"} · {c.emailDomain ? `@${c.emailDomain} auto-verifies` : "no verified domain"} · {c._count.memberships} members</div>
            </div>
            <form action={toggleCommunityAction.bind(null, c.id)}><button className="btn sm secondary">{c.active ? "Deactivate" : "Activate"}</button></form>
          </div>
          <div className="meta" style={{ marginTop: 10 }}>
            {c.subgroups.map((s) => <span key={s.id} className="pill">{s.name} · {s._count.memberships}</span>)}
          </div>
          {c.groups.length > 0 && (
            <div className="meta" style={{ marginTop: 10 }}>
              <span className="muted">Member groups:</span>
              {c.groups.map((g) => <span key={g.id} className={`pill ${g.visibility === "PRIVATE" ? "warn" : ""}`}>{g.visibility === "PRIVATE" ? "🔒" : "👥"} {g.name} · {g._count.members} · by {g.owner.name}</span>)}
            </div>
          )}
          <ActionForm action={addSubgroupAction} hidden={{ communityId: c.id }} className="inline-form">
            <input name="name" placeholder="Add area" style={{ marginTop: 10 }} />
            <Submit className="btn sm secondary">Add</Submit>
          </ActionForm>
        </div>
      ))}
    </>
  );
}

import { db } from "@/lib/db";
import { profileStats } from "@/lib/stats";
import { Avatar, RatingBadge } from "./ui";
import { accountType } from "@/lib/account";

export async function ProfileView({ userId }: { userId: string }) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { membership: { include: { community: true, subgroup: true } } } });
  const stats = await profileStats(userId);
  const reviews = await db.rating.findMany({
    where: { toId: userId, hidden: false, comment: { not: null } },
    include: { from: true },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  return (
    <>
      <div className="hero" style={{ paddingTop: 8 }}>
        <div style={{ display: "grid", placeItems: "center" }}><Avatar name={user.name} lg /></div>
        <h1 style={{ marginTop: 10 }}>{user.name}</h1>
        <div className="muted">{user.membership?.community.name}{user.membership?.subgroup.name && user.membership?.subgroup.name !== "General" ? ` · ${user.membership?.subgroup.name}` : ""}</div>
        <div style={{ marginTop: 6 }}>
          {accountType(user) === "VERIFIED" ? <span className="pill ok">✓ Verified member</span> : <span className="pill warn">Browsing member</span>}{" "}
          <RatingBadge avg={stats.rating.avg} count={stats.rating.count} />
        </div>
      </div>
      <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
        <div className="card" style={{ textAlign: "center" }}><div style={{ fontSize: 24, fontWeight: 700 }}>{stats.tripsCompleted}</div><div className="muted">Trips run</div></div>
        <div className="card" style={{ textAlign: "center" }}><div style={{ fontSize: 24, fontWeight: 700 }}>{stats.deliveriesMade}</div><div className="muted">Completed runs</div></div>
        <div className="card" style={{ textAlign: "center" }}><div style={{ fontSize: 24, fontWeight: 700 }}>{stats.requestsCompleted}</div><div className="muted">Requests</div></div>
      </div>
      {reviews.length > 0 && (
        <>
          <h2>Recent reviews</h2>
          {reviews.map((r) => (
            <div key={r.id} className="card">
              <div className="row between"><b>{"★".repeat(r.stars)}<span style={{ color: "var(--line)" }}>{"★".repeat(5 - r.stars)}</span></b><span className="muted">{r.from.name.split(" ")[0]}</span></div>
              <p className="muted" style={{ marginTop: 4, marginBottom: 0 }}>{r.comment}</p>
            </div>
          ))}
        </>
      )}
    </>
  );
}

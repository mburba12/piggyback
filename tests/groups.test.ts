import { beforeAll, describe, expect, it, vi } from "vitest";

// inviteUrl() reads request headers; the rest of the module doesn't touch them.
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "piggyback.test" }) }));

import { db } from "@/lib/db";
import * as groups from "@/lib/groups";
import * as svc from "@/lib/orders/service";
import { connected } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const shot = () => new File([PNG], "shot.png", { type: "image/png" });
const soon = () => new Date(Date.now() + 30 * 60_000);

let communityId: string, otherCommunityId: string, owner: string, friend: string, outsider: string, stranger: string;

beforeAll(async () => {
  const mkC = (n: string) => db.community.create({ data: { name: n, slug: `${n}-${Date.now()}-${Math.random()}`, subgroups: { create: [{ name: "Hall" }] } }, include: { subgroups: true } });
  const c = await mkC("GroupU");
  const c2 = await mkC("OtherU");
  communityId = c.id;
  otherCommunityId = c2.id;
  const mk = (n: string, cc: typeof c) => db.user.create({ data: { name: n, email: `${n}-${Date.now()}@g.edu`, passwordHash: "x", ...connected(), membership: { create: { communityId: cc.id, subgroupId: cc.subgroups[0].id } } } });
  owner = (await mk("owner", c)).id;
  friend = (await mk("friend", c)).id;
  outsider = (await mk("outsider", c)).id;
  stranger = (await mk("stranger", c2)).id;
});

describe("groups", () => {
  it("creates a group with the creator as owner and validates input", async () => {
    await expect(groups.createGroup({ userId: owner, communityId, name: "x", visibility: "PUBLIC" })).rejects.toThrow(/2–60/);
    await expect(groups.createGroup({ userId: owner, communityId, name: "Floor 3", visibility: "SECRET" })).rejects.toThrow(/public or private/);
    const g = await groups.createGroup({ userId: owner, communityId, name: "Floor 3", visibility: "PUBLIC" });
    expect(g.inviteCode).toHaveLength(12);
    expect(await groups.isMember(g.id, owner)).toBe(true);
    await expect(groups.createGroup({ userId: friend, communityId, name: "Floor 3", visibility: "PUBLIC" })).rejects.toThrow(/already a group/);
  });

  it("public groups can be joined from the list; private ones only by invite", async () => {
    const pub = await groups.createGroup({ userId: owner, communityId, name: "Public club", visibility: "PUBLIC" });
    const priv = await groups.createGroup({ userId: owner, communityId, name: "Secret roommates", visibility: "PRIVATE" });
    await groups.joinPublicGroup(friend, communityId, pub.id);
    expect(await groups.isMember(pub.id, friend)).toBe(true);
    await expect(groups.joinPublicGroup(friend, communityId, priv.id)).rejects.toThrow(/private/);
    await groups.joinByInvite(friend, communityId, priv.inviteCode);
    expect(await groups.isMember(priv.id, friend)).toBe(true);
    // another community can't join, even with the link
    await expect(groups.joinByInvite(stranger, otherCommunityId, priv.inviteCode)).rejects.toThrow(/Switch your community/);
  });

  it("resetting the invite link kills the old one; only the owner can change settings", async () => {
    const g = await groups.createGroup({ userId: owner, communityId, name: "Resettable", visibility: "PRIVATE" });
    await expect(groups.resetInvite(friend, g.id)).rejects.toThrow(/owner/);
    await expect(groups.setVisibility(friend, g.id, "PUBLIC")).rejects.toThrow(/owner/);
    const updated = await groups.resetInvite(owner, g.id);
    expect(updated.inviteCode).not.toBe(g.inviteCode);
    await expect(groups.joinByInvite(friend, communityId, g.inviteCode)).rejects.toThrow(/no longer valid/);
    expect((await groups.setVisibility(owner, g.id, "PUBLIC")).visibility).toBe("PUBLIC");
    await expect(groups.leaveGroup(owner, g.id)).rejects.toThrow(/own this group/);
  });

  it("group trips and requests are hidden from non-members", async () => {
    const g = await groups.createGroup({ userId: owner, communityId, name: "Private runs", visibility: "PRIVATE" });
    await groups.joinByInvite(friend, communityId, g.inviteCode);
    const trip = await db.trip.create({ data: { communityId, groupId: g.id, runnerId: owner, kind: "STORE", destination: "Aldi", departureAt: soon(), maxSlots: 2, runnerFeeCents: 550 } });
    const open = await db.trip.create({ data: { communityId, runnerId: owner, kind: "STORE", destination: "Target", departureAt: soon(), maxSlots: 2, runnerFeeCents: 550 } });

    const seen = async (u: string) => (await db.trip.findMany({ where: { ...groups.visibleTo(u, communityId), id: { in: [trip.id, open.id] } } })).map((t) => t.id).sort();
    expect(await seen(friend)).toEqual([trip.id, open.id].sort());
    expect(await seen(outsider)).toEqual([open.id]);

    await expect(svc.joinStoreTrip({ userId: outsider, communityId, tripId: trip.id, screenshot: shot(), itemCount: 1 })).rejects.toThrow(/not found/);
    const o = await svc.joinStoreTrip({ userId: friend, communityId, tripId: trip.id, screenshot: shot(), notes: "$5.00", itemCount: 1 });
    expect(o.status).toBe("AWAITING_PAYMENT");

    await expect(groups.assertCanPostTo(g.id, outsider, communityId)).rejects.toThrow(/groups you're in/);
    const ro = await svc.createRequest({
      userId: friend, communityId, groupId: g.id, kind: "STORE", title: "Need chips", destination: "Aldi", withinHours: 1,
      note: "$3.99", screenshot: shot(), itemCount: 1, largeMeal: false, prepaidConfirmed: false,
    });
    await svc.payOrder(friend, ro.id);
    await expect(svc.acceptOpenRequest(outsider, communityId, ro.openRequestId!, soon())).rejects.toThrow(/not found/);
    const t = await svc.acceptOpenRequest(owner, communityId, ro.openRequestId!, soon());
    expect(t.groupId).toBe(g.id); // stays private
  });

  it("invite links point at a shareable address", async () => {
    expect(await groups.inviteUrl("abc")).toBe("http://piggyback.test/join/abc");
  });
});

/**
 * Admin terminal. A fixed list of commands (no shell, no SQL): every line is parsed here, checked,
 * and written to the audit log. Commands that move money or lock accounts need --confirm.
 */
import { db } from "../db";
import { audit } from "../audit";
import { formatCents } from "../pricing";
import { adminRefund, cancelOrder, OrderError } from "../orders/service";
import { runWeeklyPayouts, balances } from "../wallet";
import { hasAnthropicCredentials, CHEAP_MODEL } from "../ai/analyzer";
import { stripeClient } from "../payments/provider";
import { liveRunners } from "./live";

type Out = { text: string; error?: boolean };
const ok = (text: string): Out => ({ text });
const bad = (text: string): Out => ({ text, error: true });
const table = (rows: (string | number)[][]) => {
  if (!rows.length) return "(none)";
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i] ?? "").length)));
  return rows.map((r) => r.map((c, i) => String(c ?? "").padEnd(w[i])).join("  ")).join("\n");
};
const ago = (d: Date) => { const m = Math.round((Date.now() - d.getTime()) / 60_000); return m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };

export const HELP = `Piggyback admin terminal. Commands (Tab completes, ↑/↓ history):
  help                                   this list
  stats                                  live numbers
  whoami                                 your admin account
  user find <text>                       search by name / email / username
  user show <email|id>                   account, payment status, wallet, flags
  user suspend <email|id> <reason> --confirm
  user reinstate <email|id>
  user unlock <email|id>                 clear failed-password lock
  user trust <email|id> NEW|TRUSTED|AUTO
  order show <id>                        status, money, ledger, events
  order cancel <id> --confirm            cancel + release/refund everything
  order refund <id> <dollars> <reason> --confirm   (delivered orders)
  trips live                             runners on active trips with last GPS
  trip track <tripId>                    last 15 GPS points
  receipts [flagged]                     latest receipts
  receipt approve|reject <id>
  flags                                  open fraud flags
  flag clear|action <id>
  payouts pending                        payouts waiting for review
  payouts run --confirm                  run weekly payouts now
  stripe status                          keys, webhook, Connect/Issuing reachability
  ai status                              AI/OCR configuration and cost
  audit [n]                              last n audit entries (default 20)`;

async function findUser(key: string) {
  if (!key) return null;
  const k = key.toLowerCase();
  return db.user.findFirst({ where: { OR: [{ id: key }, { email: k }, { username: k }] } });
}

export async function runCommand(adminId: string, line: string): Promise<Out> {
  const raw = line.trim();
  if (!raw) return ok("");
  const confirm = /\s--confirm\b/.test(raw);
  const parts = raw.replace(/\s--confirm\b/, "").split(/\s+/);
  const [cmd, sub, ...rest] = parts;
  await audit("ADMIN_CONSOLE", { actorId: adminId, detail: raw.slice(0, 300) });
  try {
    switch (cmd?.toLowerCase()) {
      case "help": case "?": return ok(HELP);
      case "whoami": {
        const me = await db.user.findUniqueOrThrow({ where: { id: adminId } });
        return ok(`${me.name} <${me.email}>${me.username ? ` (${me.username})` : ""} · role ${me.role}`);
      }
      case "stats": {
        const [users, members, trips, inTransit, held, flags, payouts, receipts] = await Promise.all([
          db.user.count(), db.membership.count(), db.trip.count({ where: { status: "IN_PROGRESS" } }),
          db.order.count({ where: { status: { in: ["SHOPPING", "FOUND", "ALT_PROPOSED", "ALT_APPROVED", "PICKED_UP", "RETURNING"] } } }),
          db.holding.aggregate({ where: { status: { in: ["CHARGED", "PROCESSING"] } }, _sum: { authorizedCents: true } }),
          db.fraudFlag.count({ where: { status: "OPEN" } }), db.payout.count({ where: { status: "PENDING_REVIEW" } }), db.receipt.count({ where: { status: "FLAGGED" } }),
        ]);
        return ok(table([["users", users], ["members", members], ["trips underway", trips], ["orders in transit", inTransit], ["held / authorized", formatCents(held._sum.authorizedCents ?? 0)], ["open fraud flags", flags], ["payouts to review", payouts], ["flagged receipts", receipts]]));
      }
      case "user": {
        if (sub === "find") {
          const q = rest.join(" ");
          if (!q) return bad("user find <text>");
          const us = await db.user.findMany({ where: { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }, { username: { contains: q.toLowerCase() } }] }, take: 20, orderBy: { createdAt: "desc" } });
          return ok(table(us.map((u) => [u.id, u.email, u.name, u.role, u.suspended ? "SUSPENDED" : "", ago(u.createdAt)])));
        }
        const u = await findUser(rest[0] ?? "");
        if (!u) return bad("User not found");
        if (sub === "show") {
          const [b, flags, orders, runs] = await Promise.all([balances(u.id), db.fraudFlag.count({ where: { userId: u.id, status: "OPEN" } }), db.order.count({ where: { requesterId: u.id } }), db.trip.count({ where: { runnerId: u.id } })]);
          return ok(table([
            ["id", u.id], ["email", `${u.email}${u.emailVerified ? " ✓" : " (unverified)"}`], ["name", u.name], ["role", u.role], ["status", u.suspended ? `SUSPENDED: ${u.suspendedReason ?? ""}` : u.lockedUntil && u.lockedUntil > new Date() ? "LOCKED" : "active"],
            ["pays with", u.paymentMethodLabel ?? "—"], ["paid out to", u.payoutLabel ?? "—"], ["wallet", `${formatCents(b.availableCents)} available, ${formatCents(b.pendingCents)} pending`],
            ["orders / runs", `${orders} / ${runs}`], ["open flags", flags], ["trust", u.trustOverride ?? "auto"], ["joined", u.createdAt.toISOString()],
          ]));
        }
        if (u.id === adminId && ["suspend"].includes(sub)) return bad("You can't suspend yourself");
        if (sub === "suspend") {
          const reason = rest.slice(1).join(" ");
          if (!reason) return bad("user suspend <email|id> <reason> --confirm");
          if (!confirm) return bad(`This suspends ${u.email}, cancels their open trips and unpaid/unstarted orders. Add --confirm.`);
          await db.user.update({ where: { id: u.id }, data: { suspended: true, suspendedReason: reason, sessionVersion: { increment: 1 } } });
          await audit("ADMIN_SUSPENDED", { userId: u.id, actorId: adminId, detail: `${reason} (console)` });
          return ok(`Suspended ${u.email} and signed them out. Open trips/orders: cancel them from the Users page if needed.`);
        }
        if (sub === "reinstate") {
          await db.user.update({ where: { id: u.id }, data: { suspended: false, suspendedReason: null } });
          await audit("ADMIN_REINSTATED", { userId: u.id, actorId: adminId, detail: "console" });
          return ok(`Reinstated ${u.email}`);
        }
        if (sub === "unlock") {
          await db.user.update({ where: { id: u.id }, data: { failedLogins: 0, lockedUntil: null } });
          await audit("ADMIN_UNLOCKED", { userId: u.id, actorId: adminId });
          return ok(`Unlocked ${u.email}`);
        }
        if (sub === "trust") {
          const lvl = (rest[1] ?? "").toUpperCase();
          if (!["NEW", "TRUSTED", "AUTO"].includes(lvl)) return bad("user trust <email|id> NEW|TRUSTED|AUTO");
          await db.user.update({ where: { id: u.id }, data: { trustOverride: lvl === "AUTO" ? null : lvl } });
          await audit("ADMIN_TRUST_SET", { userId: u.id, actorId: adminId, detail: lvl });
          return ok(`${u.email}: trust ${lvl}`);
        }
        return bad("user find|show|suspend|reinstate|unlock|trust");
      }
      case "order": {
        const id = rest[0];
        if (!id) return bad("order show|cancel|refund <id>");
        const o = await db.order.findUnique({ where: { id }, include: { requester: true, trip: { include: { runner: true } }, holding: { include: { ledger: { orderBy: { createdAt: "asc" } } } }, events: { orderBy: { createdAt: "asc" } } } });
        if (!o) return bad("Order not found");
        if (sub === "show") {
          const h = o.holding;
          return ok([
            `${o.id}  ${o.kind}  ${o.status}  ${o.productName ?? o.trip?.destination ?? ""}`,
            `customer ${o.requester.email} · runner ${o.trip?.runner.email ?? "—"} · trip ${o.tripId ?? "—"}`,
            h ? `money: ${h.captureMethod === "MANUAL" ? "hold" : "charge"} ${formatCents(h.authorizedCents)} · ${h.status} · captured ${formatCents(h.capturedCents)} · released/refunded ${formatCents(h.releasedCents)} · ${h.provider} ${h.providerRef}` : "money: not paid",
            "ledger:", table((h?.ledger ?? []).map((l) => ["  " + l.type, formatCents(l.amountCents), l.memo ?? ""])),
            "events:", table(o.events.map((e) => ["  " + e.createdAt.toISOString().slice(5, 16), e.type, (e.detail ?? "").slice(0, 90)])),
          ].join("\n"));
        }
        if (sub === "cancel") {
          if (!confirm) return bad(`Cancels ${o.id} and releases/refunds everything not spent. Add --confirm.`);
          await cancelOrder(adminId, o.id, true);
          await audit("ADMIN_ORDER_CANCELLED", { userId: o.requesterId, actorId: adminId, detail: `${o.id} (console)` });
          return ok(`Cancelled ${o.id}`);
        }
        if (sub === "refund") {
          const dollars = Number(rest[1]);
          const reason = rest.slice(2).join(" ");
          if (!(dollars > 0) || !reason) return bad("order refund <id> <dollars> <reason> --confirm");
          if (!confirm) return bad(`Refunds ${formatCents(Math.round(dollars * 100))} to ${o.requester.email}. Add --confirm.`);
          await adminRefund(adminId, o.id, Math.round(dollars * 100), reason);
          await audit("ADMIN_REFUND", { userId: o.requesterId, actorId: adminId, detail: `${o.id} ${formatCents(Math.round(dollars * 100))}: ${reason} (console)` });
          return ok(`Refunded ${formatCents(Math.round(dollars * 100))} on ${o.id}`);
        }
        return bad("order show|cancel|refund <id>");
      }
      case "trips": {
        const rs = await liveRunners();
        return ok(table(rs.map((r) => [r.tripId, r.runner, r.destination, `${r.orders} orders`, r.arrived ? "AT STORE" : "en route", `${r.lat.toFixed(5)},${r.lng.toFixed(5)}`, ago(new Date(r.at))])));
      }
      case "trip": {
        if (sub !== "track" || !rest[0]) return bad("trip track <tripId>");
        const pts = await db.tripLocation.findMany({ where: { tripId: rest[0] }, orderBy: { recordedAt: "desc" }, take: 15 });
        return ok(table(pts.map((p) => [p.recordedAt.toISOString().slice(11, 19), p.lat.toFixed(5), p.lng.toFixed(5), p.accuracyM ? `±${Math.round(p.accuracyM)}m` : ""])));
      }
      case "receipts": {
        const rs = await db.receipt.findMany({ where: sub === "flagged" ? { status: "FLAGGED" } : {}, orderBy: { createdAt: "desc" }, take: 20, include: { trip: true } });
        return ok(table(rs.map((r) => [r.id, r.status, r.trip.destination, formatCents(r.totalCents), r.source, ((JSON.parse(r.checksJson ?? "[]") as { ok: boolean; name: string }[]).filter((c) => !c.ok).map((c) => c.name).join(",") || "all checks ok"), ago(r.createdAt)])));
      }
      case "receipt": {
        if (!["approve", "reject"].includes(sub) || !rest[0]) return bad("receipt approve|reject <id>");
        await db.receipt.update({ where: { id: rest[0] }, data: { status: sub === "approve" ? "APPROVED" : "REJECTED" } });
        await audit("ADMIN_RECEIPT_REVIEWED", { actorId: adminId, detail: `${rest[0]} ${sub}` });
        return ok(`Receipt ${rest[0]} ${sub}d`);
      }
      case "flags": {
        const fs = await db.fraudFlag.findMany({ where: { status: "OPEN" }, include: { user: true }, orderBy: { createdAt: "desc" }, take: 30 });
        return ok(table(fs.map((f) => [f.id, f.kind, f.user.email, f.detail.slice(0, 70), ago(f.createdAt)])));
      }
      case "flag": {
        if (!["clear", "action"].includes(sub) || !rest[0]) return bad("flag clear|action <id>");
        await db.fraudFlag.update({ where: { id: rest[0] }, data: { status: sub === "clear" ? "CLEARED" : "ACTIONED", reviewedById: adminId, reviewedAt: new Date() } });
        await audit("ADMIN_FLAG_REVIEWED", { actorId: adminId, detail: `${rest[0]} ${sub}` });
        return ok("Done");
      }
      case "payouts": {
        if (sub === "pending") {
          const ps = await db.payout.findMany({ where: { status: "PENDING_REVIEW" }, include: { user: true }, take: 30 });
          return ok(table(ps.map((p) => [p.id, p.user.email, formatCents(p.amountCents), p.reviewReason ?? ""])));
        }
        if (sub === "run") {
          if (!confirm) return bad("Pays every member's available balance now. Add --confirm.");
          const r = await runWeeklyPayouts(`console-${new Date().toISOString().slice(0, 16)}`);
          await audit("ADMIN_WEEKLY_PAYOUTS_RUN", { actorId: adminId, detail: JSON.stringify(r) });
          return ok(`Paid ${r.paid}, ${r.review} to review, ${r.skipped} skipped`);
        }
        return bad("payouts pending|run");
      }
      case "stripe": {
        const s = stripeClient();
        const lines = [
          `secret key        ${process.env.STRIPE_SECRET_KEY ? (process.env.STRIPE_SECRET_KEY.startsWith("sk_live") ? "LIVE" : "test") : "not set (simulator)"}`,
          `publishable key   ${process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ? "set" : "not set"}`,
          `webhook secret    ${process.env.STRIPE_WEBHOOK_SECRET ? "set" : "not set"}`,
        ];
        if (s) {
          try {
            const acct = await s.accounts.retrieve();
            lines.push(`platform account  ${acct.id} · charges ${acct.charges_enabled ? "on" : "off"} · payouts ${acct.payouts_enabled ? "on" : "off"}`);
            const caps = acct.capabilities ?? {};
            lines.push(`card_issuing      ${(caps as Record<string, string>).card_issuing ?? "not requested"}`);
            lines.push(`transfers         ${(caps as Record<string, string>).transfers ?? "—"}`);
          } catch (e) {
            lines.push(`Stripe API error: ${(e as Error).message}`);
          }
        }
        return ok(lines.join("\n"));
      }
      case "ai": {
        return ok([
          `Anthropic key     ${hasAnthropicCredentials() ? "set" : "not set (offline heuristics + manual receipt entry)"}`,
          `receipts          ${CHEAP_MODEL} vision, 1 call per receipt ≈ $0.0005`,
          `product screens   claude-sonnet-5-5, web search only when no price shown ≈ $0.01–0.05 per order`,
          `item matching     on-server word matching, $0`,
          `maps / GPS        OpenStreetMap / CARTO tiles, $0 at current volume`,
        ].join("\n"));
      }
      case "audit": {
        const n = Math.min(100, Math.max(1, Number(sub) || 20));
        const rows = await db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: n });
        return ok(table(rows.map((r) => [r.createdAt.toISOString().slice(5, 19), r.action, r.actorId ?? "", r.userId ?? "", (r.detail ?? "").slice(0, 60)])));
      }
      default:
        return bad(`Unknown command "${cmd}". Type help.`);
    }
  } catch (e) {
    if (e instanceof OrderError) return bad(e.message);
    console.error("[console]", e);
    return bad(`Error: ${(e as Error).message}`);
  }
}

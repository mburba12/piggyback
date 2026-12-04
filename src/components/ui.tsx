import Link from "next/link";
import { STATUS_LABEL } from "@/lib/constants";

const PALETTE = ["#cc0000", "#0071ce", "#e51937", "#2a7a3b", "#7b3fa0", "#c8601a", "#2b6cb0", "#b83280", "#4a5568"];

export function DestLogo({ name }: { name: string }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const initials = name.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return <div className="logo" style={{ background: PALETTE[h % PALETTE.length] }} aria-hidden>{initials || "?"}</div>;
}

export function Avatar({ name, lg }: { name: string; lg?: boolean }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  return <div className={`avatar${lg ? " lg" : ""}`} style={{ background: `hsl(${hue} 70% 88%)`, color: `hsl(${hue} 55% 28%)` }} aria-hidden>{initials}</div>;
}

export function RatingBadge({ avg, count }: { avg: number | null; count: number }) {
  if (!count || avg == null) return <span className="muted">New member</span>;
  return <span>★ <b>{avg.toFixed(1)}</b> <span className="muted">({count})</span></span>;
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    ["COMPLETED", "DELIVERED", "FOUND", "ALT_APPROVED"].includes(status) ? "ok"
    : ["CANCELLED", "REFUNDED", "NOT_FOUND", "DISPUTED"].includes(status) ? "bad"
    : ["AWAITING_PAYMENT", "ALT_PROPOSED"].includes(status) ? "warn"
    : "brand";
  return <span className={`pill ${tone}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function relTime(d: Date, now = new Date()): string {
  const mins = Math.round((d.getTime() - now.getTime()) / 60000);
  const abs = Math.abs(mins);
  const clock = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const sameDay = d.toDateString() === now.toDateString();
  if (abs < 1) return "now";
  if (mins > 0 && mins < 60) return `in ${mins} min · ${clock}`;
  if (mins < 0 && abs < 60) return `${abs} min ago`;
  if (sameDay) return `today ${clock}`;
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  if (d.toDateString() === tomorrow.toDateString()) return `tomorrow ${clock}`;
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + ` ${clock}`;
}

/** One-line explanation of the two-tier pricing (decision 121). */
export function PricingNote({ kind }: { kind: string }) {
  return (
    <p className="muted" style={{ fontSize: 12 }}>
      {kind === "RESTAURANT"
        ? "Fast food: $8.00 flat per order — $5.00 goes to your driver, $3.00 to Piggyback. Your food is prepaid in the restaurant's app."
        : "No markups: you reimburse the exact store receipt, plus a $5.50 driver fee and a platform fee of $2.50 + 5% of (receipt + driver fee), which covers payment protection and card processing."}
    </p>
  );
}

export function kindLabel(kind: string) {
  return kind === "RESTAURANT" ? "Food" : "Store";
}

/** "🔒 Roommates" / "👥 Runners Club" — marks a trip or request posted to a group. */
export function GroupPill({ group, link }: { group: { id: string; name: string; visibility: string }; link?: boolean }) {
  const pill = (
    <span className="pill brand" title={group.visibility === "PRIVATE" ? "Private group — only members see this" : "Group — only members see this"}>
      {group.visibility === "PRIVATE" ? "🔒" : "👥"} {group.name}
    </span>
  );
  return link ? <Link href={`/groups/${group.id}`}>{pill}</Link> : pill;
}

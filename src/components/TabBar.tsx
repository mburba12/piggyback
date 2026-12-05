"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

const ICON = {
  trips: "M3 17h2l2-6h10l2 6h2M7 17a2 2 0 1 0 0 .01M17 17a2 2 0 1 0 0 .01M9 11V7h6v4",
  requests: "M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01",
  runs: "M6 19c4 0 3-7 6-7s2-7 6-7M6 19a2 2 0 1 0 0 .01M18 5a2 2 0 1 0 0 .01",
  plus: "M12 5v14M5 12h14",
  activity: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4",
  me: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  groups: "M17 20v-2a4 4 0 0 0-3-3.87M7 20v-2a4 4 0 0 1 3-3.87M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  wallet: "M3 7h18v12H3zM3 7l3-4h12l3 4M16 13h2",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.8-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 4.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.8 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 19.4 9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 2z",
  admin: "M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6z",
};

/**
 * Phone: bottom tab bar (5 tabs, big Post button in the middle).
 * Computer: the same element becomes a left sidebar with extra links (CSS in globals.css).
 */
export function TabBar({ unread, name, community, isAdmin }: { unread: number; name?: string; community?: string; isAdmin?: boolean }) {
  const path = usePathname();
  const is = (p: string) => (p === "/home" ? path === "/home" || path.startsWith("/trips") : path.startsWith(p));
  return (
    <div className="tabs">
      <div className="side-brand">
        <img className="mark logo" src="/logo-160.webp" alt="" width={32} height={32} />
        <div>
          <b>Piggyback</b>
          {community && <div className="muted">{community}</div>}
        </div>
      </div>
      <nav>
        <Link href="/home" className={is("/home") ? "active" : ""}>
          <Icon d={ICON.trips} />
          Feed
        </Link>
        <Link href="/requests" className={is("/requests") ? "active" : ""}>
          <Icon d={ICON.requests} />
          Requests
        </Link>
        <Link href="/runs" className={is("/runs") ? "active" : ""}>
          <Icon d={ICON.runs} />
          Runs
        </Link>
        <Link href="/post" className="post" aria-label="Post a trip or request">
          <span className="plus"><Icon d={ICON.plus} /></span>
          <span className="side-only">Post</span>
        </Link>
        <Link href="/activity" className={is("/activity") || path.startsWith("/orders") || path.startsWith("/scan") ? "active" : ""}>
          {unread > 0 && <span className="dot" aria-label={`${unread} unread`} />}
          <Icon d={ICON.activity} />
          Activity
        </Link>
        <Link href="/groups" className={`side-only ${is("/groups") ? "active" : ""}`}>
          <Icon d={ICON.groups} />
          Groups
        </Link>
        <Link href="/wallet" className={`side-only ${is("/wallet") ? "active" : ""}`}>
          <Icon d={ICON.wallet} />
          Piggybank
        </Link>
        <Link href="/settings" className={`side-only ${is("/settings") ? "active" : ""}`}>
          <Icon d={ICON.settings} />
          Settings
        </Link>
        {isAdmin && (
          <Link href="/admin" className="side-only">
            <Icon d={ICON.admin} />
            Admin
          </Link>
        )}
        <Link href="/profile" className={is("/profile") || path.startsWith("/u/") ? "active" : ""}>
          <Icon d={ICON.me} />
          {name ? <span className="side-only">{name.split(" ")[0] === "Piggyback" ? "Account" : name.split(" ")[0]}</span> : null}
          <span className="tab-only">Me</span>
        </Link>
      </nav>
    </div>
  );
}

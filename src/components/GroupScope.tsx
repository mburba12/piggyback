"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * The small label above a page title, as a button: it names what you're looking at (one of your
 * groups, or your whole community). Tap it to switch. The choice lives in the URL (?g=<id> | ?g=all).
 */
export function GroupScope({ groups, current, community }: { groups: { id: string; name: string }[]; current: string; community: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const go = (g: string) => {
    const q = new URLSearchParams(params.toString());
    q.set("g", g);
    setOpen(false);
    router.push(`${path}?${q}`);
  };
  const label = current === "all" ? "Everyone" : groups.find((g) => g.id === current)?.name ?? "Everyone";
  const Item = ({ id, name, hint }: { id: string; name: string; hint: string }) => (
    <button type="button" role="menuitemradio" aria-checked={current === id} className={`scope-item${current === id ? " on" : ""}`} onClick={() => go(id)}>
      <span>{name}</span><small>{hint}</small>{current === id && <b aria-hidden>✓</b>}
    </button>
  );
  return (
    <div className="scope sub" ref={box}>
      <span className="ellipsis scope-community">{community}</span>
      <button type="button" className="scope-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="ellipsis">{label}</span><span aria-hidden className="scope-caret">▾</span>
      </button>
      {open && (
        <div className="scope-menu" role="menu">
          {groups.length > 0 && <div className="scope-head">Your groups</div>}
          {groups.map((g) => <Item key={g.id} id={g.id} name={g.name} hint="Group" />)}
          <div className="scope-head">Community</div>
          <Item id="all" name={`Everyone in ${community}`} hint="All runs and requests you can see" />
          <Link href="/groups" className="scope-link" onClick={() => setOpen(false)}>{groups.length ? "Manage groups" : "Join or start a group"} →</Link>
        </div>
      )}
    </div>
  );
}

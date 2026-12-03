"use client";

import { useEffect, useId, useRef, useState } from "react";

export type CommunityResult = { id: string; name: string; city: string | null; zipCode: string | null; kind: string; subgroupId: string };

const KIND_LABEL: Record<string, string> = { UNIVERSITY: "School", ZIP: "ZIP area", APARTMENT: "Apartments", NEIGHBORHOOD: "Neighborhood", HOA: "HOA", MILITARY: "Base", OFFICE: "Office", OTHER: "Community" };

/**
 * Type-ahead community picker (school, city or ZIP). Submits the chosen community's default
 * subgroup as `subgroupId` (hidden input), so the server actions stay unchanged.
 *
 * - Debounced (250 ms) and ignores out-of-order responses.
 * - Works with touch (tap a result) and keyboard (↑/↓, Enter, Esc).
 * - The form can't be submitted until a result is picked (the hidden field is required via
 *   a visually-hidden text input with `required`).
 */
export default function CommunitySearch({ initial, name = "subgroupId" }: { initial?: { label: string; subgroupId: string } | null; name?: string }) {
  const listId = useId();
  const [query, setQuery] = useState(initial?.label ?? "");
  const [results, setResults] = useState<CommunityResult[]>([]);
  const [picked, setPicked] = useState<{ label: string; subgroupId: string } | null>(initial ?? null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "empty">("idle");
  const seq = useRef(0);

  useEffect(() => {
    if (picked && query === picked.label) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setStatus("idle");
      return;
    }
    const mine = ++seq.current;
    setStatus("loading");
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/community-search?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (mine !== seq.current) return; // a newer search is running
        if (!res.ok || !Array.isArray(data)) throw new Error(data?.error);
        setResults(data);
        setActive(0);
        setOpen(true);
        setStatus(data.length ? "idle" : "empty");
      } catch {
        if (mine === seq.current) setStatus("error");
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query, picked]);

  function choose(r: CommunityResult) {
    const label = r.name;
    setPicked({ label, subgroupId: r.subgroupId });
    setQuery(label);
    setOpen(false);
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); choose(results[active]); }
    else if (e.key === "Escape") setOpen(false);
  }

  return (
    <div className="combo">
      <input
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setPicked(null); }}
        onKeyDown={onKey}
        onFocus={() => results.length && !picked && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="School, city or ZIP code"
        autoComplete="off"
        enterKeyHint="search"
      />
      {/* Holds the chosen subgroup; `required` stops the form until something is picked. */}
      <input className="combo-value" name={name} value={picked?.subgroupId ?? ""} onChange={() => {}} required tabIndex={-1} aria-hidden />
      {picked && <div className="combo-picked">✓ {picked.label}</div>}
      {!picked && status === "loading" && <div className="combo-note">Searching…</div>}
      {!picked && status === "empty" && <div className="combo-note">No matches. Try your school&apos;s full name, your city, or your ZIP code.</div>}
      {!picked && status === "error" && <div className="combo-note error">Search isn&apos;t working right now. Try again in a moment.</div>}
      {!picked && query.trim().length < 2 && <div className="combo-note">Type at least 2 letters, e.g. “Olivet”, “Chicago IL” or “60914”.</div>}
      {open && results.length > 0 && (
        <ul className="combo-list" id={listId} role="listbox">
          {results.map((r, i) => (
            <li
              key={r.id}
              role="option"
              aria-selected={i === active}
              className={i === active ? "active" : ""}
              onMouseDown={(e) => { e.preventDefault(); choose(r); }}
              onMouseEnter={() => setActive(i)}
            >
              <b>{r.name}</b>
              <span className="muted"> · {KIND_LABEL[r.kind] ?? "Community"}{r.kind !== "ZIP" && r.city ? ` · ${r.city}` : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

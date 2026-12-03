"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { consoleAction } from "@/lib/actions/console";

const WORDS = ["help", "stats", "whoami", "user find ", "user show ", "user suspend ", "user reinstate ", "user unlock ", "user trust ", "order show ", "order cancel ", "order refund ", "trips live", "trip track ", "receipts", "receipts flagged", "receipt approve ", "receipt reject ", "flags", "flag clear ", "flag action ", "payouts pending", "payouts run --confirm", "stripe status", "ai status", "audit "];

export function AdminTerminal({ who }: { who: string }) {
  const [lines, setLines] = useState<{ t: string; k: "cmd" | "out" | "err" }[]>([{ t: "Piggyback admin terminal. Type help.", k: "out" }]);
  const [value, setValue] = useState("");
  const [hist, setHist] = useState<string[]>([]);
  const [pos, setPos] = useState(-1);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [lines]);
  function run(line: string) {
    if (!line.trim()) return;
    if (line.trim() === "clear") { setLines([]); setValue(""); return; }
    setLines((l) => [...l, { t: `${who}$ ${line}`, k: "cmd" }]);
    setHist((h) => [line, ...h.filter((x) => x !== line)].slice(0, 100));
    setPos(-1);
    setValue("");
    start(async () => {
      const r = await consoleAction(line).catch((e: Error) => ({ text: e.message, error: true }));
      setLines((l) => [...l, { t: r.text, k: r.error ? "err" : "out" }]);
    });
  }
  return (
    <div className="term" onClick={() => document.getElementById("term-in")?.focus()}>
      {lines.map((l, i) => <pre key={i} className={l.k === "cmd" ? "cmd" : l.k === "err" ? "err" : undefined}>{l.t}</pre>)}
      {pending && <pre className="muted">…</pre>}
      <div ref={end} />
      <form onSubmit={(e) => { e.preventDefault(); run(value); }}>
        <span className="cmd">{who}$</span>
        <input
          id="term-in"
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") { e.preventDefault(); const p = Math.min(hist.length - 1, pos + 1); if (p >= 0) { setPos(p); setValue(hist[p]); } }
            if (e.key === "ArrowDown") { e.preventDefault(); const p = pos - 1; setPos(p); setValue(p >= 0 ? hist[p] : ""); }
            if (e.key === "Tab") { e.preventDefault(); const m = WORDS.filter((w) => w.startsWith(value)); if (m.length === 1) setValue(m[0]); else if (m.length) setLines((l) => [...l, { t: m.join("   "), k: "out" }]); }
          }}
          aria-label="Command"
        />
      </form>
    </div>
  );
}

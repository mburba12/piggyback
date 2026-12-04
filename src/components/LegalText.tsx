import Link from "next/link";
import type { ReactNode } from "react";

/** Inline: **bold** and [text](/link). */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[(.+?)\]\((.+?)\)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<b key={`${key}b${i++}`}>{m[1]}</b>);
    else out.push(m[3].startsWith("/") ? <Link key={`${key}l${i++}`} href={m[3]}>{m[2]}</Link> : <a key={`${key}l${i++}`} href={m[3]}>{m[2]}</a>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Renders the small Markdown subset the legal documents use: ## / ### headings, paragraphs, "- " lists. */
export function LegalText({ source }: { source: string }) {
  const blocks = source.trim().split(/\n{2,}/);
  return (
    <div className="legal">
      {blocks.map((b, n) => {
        const k = `k${n}`;
        if (b.startsWith("### ")) return <h3 key={k}>{inline(b.slice(4), k)}</h3>;
        if (b.startsWith("## ")) return <h2 key={k}>{inline(b.slice(3), k)}</h2>;
        if (b.split("\n").every((l) => l.startsWith("- "))) {
          return <ul key={k}>{b.split("\n").map((l, j) => <li key={j}>{inline(l.slice(2), `${k}-${j}`)}</li>)}</ul>;
        }
        return <p key={k}>{inline(b.replace(/\n/g, " "), k)}</p>;
      })}
    </div>
  );
}

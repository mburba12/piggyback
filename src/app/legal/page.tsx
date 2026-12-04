import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_DOCS } from "@/lib/legal/docs";
import { COMPANY, EFFECTIVE_DATE } from "@/lib/legal/company";

export const metadata: Metadata = { title: "Legal · Piggyback" };

export default function LegalIndex() {
  return (
    <div className="app">
      <div className="screen legal">
        <Link href="/" className="back">‹ Piggyback</Link>
        <h1>Legal</h1>
        <p className="muted">Policies of {COMPANY.legalName}. Effective {EFFECTIVE_DATE}.</p>
        <div className="stack">
          {LEGAL_DOCS.map((d) => (
            <Link key={d.slug} href={`/legal/${d.slug}`} className="card" style={{ display: "block", color: "inherit", textDecoration: "none" }}>
              <b>{d.title}</b>
              <div className="muted" style={{ fontSize: 13 }}>{d.summary}</div>
            </Link>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 13, marginTop: 24 }}>
          Questions: <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> · {COMPANY.address}
        </p>
      </div>
    </div>
  );
}

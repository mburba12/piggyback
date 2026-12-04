import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LegalText } from "@/components/LegalText";
import { LEGAL_DOCS, legalDoc } from "@/lib/legal/docs";

export function generateStaticParams() {
  return LEGAL_DOCS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const doc = legalDoc((await params).slug);
  return { title: doc ? `${doc.title} · Piggyback` : "Piggyback" };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const doc = legalDoc((await params).slug);
  if (!doc) notFound();
  return (
    <div className="app">
      <div className="screen legal">
        <Link href="/legal" className="back">‹ All policies</Link>
        <h1>{doc.title}</h1>
        <LegalText source={doc.body} />
      </div>
    </div>
  );
}

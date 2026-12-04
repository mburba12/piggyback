import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Piggyback" };

/** First screen of the App Store / Google Play app (DECISIONS #129, #130): logo and a Log in button, nothing else. */
export default async function Welcome() {
  if (await currentUserId()) redirect("/home");
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: "24px 24px calc(24px + env(safe-area-inset-bottom))", background: "#fcf2d1", color: "#4a1020", textAlign: "center", fontFamily: "Inter, system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif" }}>
      <div style={{ width: "100%", maxWidth: 340 }}>
        <img src="/logo.png" alt="" width={136} height={136} style={{ borderRadius: 32, boxShadow: "0 10px 30px rgba(74,16,32,.12)" }} />
        <h1 style={{ margin: "18px 0 6px", fontSize: 34, letterSpacing: "-0.02em" }}>Piggyback</h1>
        <p style={{ margin: "0 0 36px", opacity: 0.75 }}>Someone&apos;s already going. Tag along.</p>
        <Link href="/login" style={{ display: "block", padding: "16px 20px", borderRadius: 999, background: "#d65a76", color: "#fff", fontWeight: 700, fontSize: 18, textDecoration: "none" }}>
          Log in
        </Link>
        <p style={{ marginTop: 18, opacity: 0.8 }}>
          New here? <Link href="/signup" style={{ color: "#b53e5c", fontWeight: 700 }}>Create an account</Link>
        </p>
      </div>
    </main>
  );
}

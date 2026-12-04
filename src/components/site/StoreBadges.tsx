import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@/lib/app-links";
import { COMPANY } from "@/lib/legal/company";

const badge: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 8, background: "#000", color: "#fff",
  border: "1px solid #a6a6a6", borderRadius: 12, padding: "6px 14px 6px 10px", textDecoration: "none", lineHeight: 1.05,
};

/** The only links that send people to download the app. Swap in Apple/Google's official badge art before launch. */
export function StoreBadges({ center = false }: { center?: boolean }) {
  return (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: center ? "center" : "flex-start" }}>
      <a href={APP_STORE_URL} style={badge} aria-label="Download on the App Store">
        <svg width="22" height="26" viewBox="0 0 384 512" fill="#fff" aria-hidden="true"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>
        <span><span style={{ fontSize: 10, display: "block" }}>Download on the</span><span style={{ fontSize: 20, fontWeight: 500 }}>App Store</span></span>
      </a>
      <a href={GOOGLE_PLAY_URL} style={badge} aria-label="Get it on Google Play">
        <svg width="22" height="24" viewBox="0 0 24 26" aria-hidden="true"><path d="M1 1l12 12L1 25z" fill="#00d7fe"/><path d="M1 1l16 9-4 3z" fill="#00f076"/><path d="M1 25l16-9-4-3z" fill="#ff3a44"/><path d="M17 10l5 3-5 3-4-3z" fill="#ffd400"/></svg>
        <span><span style={{ fontSize: 10, display: "block" }}>GET IT ON</span><span style={{ fontSize: 20, fontWeight: 500 }}>Google Play</span></span>
      </a>
    </div>
  );
}

/** Opens the website's own login. Never prompts for an app download. */
export function LoginButton({ solid = false }: { solid?: boolean }) {
  return (
    <a href="/login" style={{ padding: "9px 20px", borderRadius: 999, textDecoration: "none", fontWeight: 500,
      background: solid ? "var(--ink)" : "transparent", color: solid ? "var(--bg)" : "var(--ink)", border: "1px solid var(--ink)" }}>
      Log in
    </a>
  );
}

export function Footer() {
  return (
    <footer style={{ padding: "28px 20px", textAlign: "center", fontSize: 13, color: "var(--muted)" }}>
      <a href="/legal/terms">Terms</a> · <a href="/legal/privacy">Privacy</a> · <a href="/legal">All policies</a> · © {new Date().getFullYear()} {COMPANY.legalName}
    </footer>
  );
}

/** The pig art sits a little up and left in logo.png; this nudges it to the middle of a rounded cream tile. */
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: size * 0.26, background: "#fbf1d6", overflow: "hidden", display: "inline-flex", flexShrink: 0 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" width={size} height={size} style={{ transform: "translate(2%, 4%) scale(0.94)" }} />
    </span>
  );
}

import Link from "next/link";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { redirect } from "next/navigation";
import { canOfferPhoneHandoff, lanAddresses } from "@/lib/lan";

export const dynamic = "force-dynamic";

/** Shown on the computer running the demo: scan to open Piggyback on a phone. */
export default async function PhonePage() {
  const h = await headers();
  if (!canOfferPhoneHandoff(h.get("user-agent"))) redirect("/login");
  const host = h.get("host") ?? "localhost:3400";
  const port = host.includes(":") ? host.split(":").pop() : "80";
  const ips = lanAddresses();
  const urls = ips.map((ip) => `http://${ip}:${port}/login`);
  const qr = urls[0] ? await QRCode.toDataURL(urls[0], { margin: 1, width: 560 }) : null;

  return (
    <div className="app">
      <div className="screen">
        <div className="hero" style={{ paddingBottom: 8 }}>
          <div className="mark">📱</div>
          <h1>Try Piggyback on your phone</h1>
          <p className="muted">Point your phone&apos;s camera at the code and tap the link that pops up.</p>
        </div>

        {qr ? (
          <>
            <div className="qr">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt={`QR code for ${urls[0]}`} />
            </div>
            <p style={{ textAlign: "center", marginTop: 12 }}>
              <a href={urls[0]} style={{ color: "var(--brand)", fontWeight: 700, wordBreak: "break-all" }}>{urls[0]}</a>
            </p>
          </>
        ) : (
          <div className="alert error">This computer isn&apos;t connected to a network, so a phone can&apos;t reach it. Connect to Wi-Fi and reload.</div>
        )}

        <div className="card stack" style={{ marginTop: 12 }}>
          <b>If your phone can&apos;t open it</b>
          <ol className="muted" style={{ margin: 0, paddingLeft: 18 }}>
            <li>Make sure your phone is on the <b>same Wi-Fi</b> as this computer (not cellular data).</li>
            <li>If Windows asked about <b>Node.js / firewall</b>, choose <b>Allow</b>. If you missed it, see the README for how to allow it.</li>
            <li>On guest or school Wi-Fi, devices often can&apos;t see each other. Try a home network or your phone&apos;s hotspot.</li>
            {urls.length > 1 && (
              <li>Try another address for this computer:{" "}
                {urls.slice(1).map((u) => <a key={u} href={u} style={{ color: "var(--brand)", display: "block", wordBreak: "break-all" }}>{u}</a>)}
              </li>
            )}
          </ol>
        </div>

        <div className="card">
          <b>Demo logins</b> <span className="muted">(password <code>piggyback123</code>)</span>
          <div className="muted" style={{ marginTop: 4 }}>ava@olivet.edu · jordan@olivet.edu</div>
          <p className="muted" style={{ marginTop: 6, marginBottom: 0 }}>Tip: sign in as Ava on your phone and Jordan on this computer to play both sides of a trip.</p>
        </div>

        <Link href="/login" className="btn secondary" style={{ marginTop: 4 }}>Continue on this computer</Link>
      </div>
    </div>
  );
}

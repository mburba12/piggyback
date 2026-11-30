import Link from "next/link";
import { Scanner } from "./Scanner";

export default function ScanPage() {
  return (
    <div className="screen">
      <Link href="/activity" className="back">‹ Back</Link>
      <h1>Scan handoff code</h1>
      <p className="muted" style={{ marginBottom: 12 }}>Hand over the order, then scan the QR code on the requester&apos;s phone. This confirms delivery and releases your fee.</p>
      <Scanner />
    </div>
  );
}

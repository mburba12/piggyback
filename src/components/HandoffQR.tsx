"use client";
import { useCallback, useEffect, useState } from "react";
import { handoffCodeAction } from "@/lib/actions/handoff";

type Code = { dataUrl: string; shortCode: string; expiresAt: string } | { error: string };

export function HandoffQR({ orderId }: { orderId: string }) {
  const [code, setCode] = useState<Code | null>(null);
  const load = useCallback(async () => setCode(await handoffCodeAction(orderId)), [orderId]);
  useEffect(() => {
    load();
    const t = setInterval(load, 9 * 60_000); // tokens live 10 minutes
    return () => clearInterval(t);
  }, [load]);

  if (!code) return <div className="qr" style={{ minHeight: 280 }}><span className="muted">Generating code…</span></div>;
  if ("error" in code) return <div className="alert error">{code.error}</div>;
  return (
    <div className="stack">
      <div className="qr">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={code.dataUrl} alt="Handoff QR code" />
      </div>
      <div className="code" aria-label="Backup code">{code.shortCode}</div>
      <p className="muted" style={{ textAlign: "center" }}>Show this to your runner when they hand you your order. Only scan it once you have it.</p>
    </div>
  );
}

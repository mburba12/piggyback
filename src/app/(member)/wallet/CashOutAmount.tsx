"use client";
import { useState } from "react";

const fmt = (c: number) => `$${(c / 100).toFixed(2)}`;

/** Amount field with a live fee preview (1%, min $0.50). */
export function CashOutAmount({ maxCents }: { maxCents: number }) {
  const [v, setV] = useState((maxCents / 100).toFixed(2));
  const cents = Math.round(Number(v) * 100) || 0;
  const fee = cents > 0 ? Math.max(50, Math.ceil(cents * 0.01)) : 0;
  return (
    <>
      <label className="field">
        <span>Amount ($)</span>
        <input name="amount" type="number" step="0.01" min="1" max={(maxCents / 100).toFixed(2)} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} required />
      </label>
      {cents > 0 && (
        <p className="muted" style={{ marginTop: -4 }}>
          Fee {fmt(fee)} · you receive <b>{fmt(Math.max(0, cents - fee))}</b>
          {cents > maxCents && <span style={{ color: "var(--bad)" }}> · more than your available {fmt(maxCents)}</span>}
        </p>
      )}
      <label className="check">
        <input type="checkbox" name="feeOk" required />{" "}
        <span>I understand instant cash-out costs 1% (minimum $0.50){cents > 0 ? `, which is ${fmt(fee)} here` : ""}, taken from this payout and not refundable. Weekly payouts on Fridays are free.</span>
      </label>
    </>
  );
}

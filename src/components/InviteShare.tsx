"use client";
import { useEffect, useState } from "react";

/** Invite link with Copy and (on phones) the native Share sheet. */
export function InviteShare({ url, groupName }: { url: string; groupName: string }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === "function"), []);
  const text = `Join my group "${groupName}" on Piggyback`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Plain http on a LAN address has no clipboard API — fall back to selecting the text.
      const el = document.getElementById("invite-url") as HTMLInputElement | null;
      el?.select();
      document.execCommand?.("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="stack">
      <input id="invite-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} style={{ fontSize: 14 }} aria-label="Invite link" />
      <div className="row">
        <button type="button" className="btn sm" onClick={copy}>{copied ? "Copied ✓" : "Copy link"}</button>
        {canShare && (
          <button type="button" className="btn sm secondary" onClick={() => navigator.share({ title: groupName, text, url }).catch(() => {})}>
            Share…
          </button>
        )}
        <a className="btn sm secondary" href={`sms:?&body=${encodeURIComponent(`${text}: ${url}`)}`}>Text it</a>
      </div>
    </div>
  );
}

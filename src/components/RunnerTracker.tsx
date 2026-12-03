"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Runs on the runner's trip page while the trip is active: shares GPS about every 15 seconds and
 * keeps the screen awake. Phones stop GPS when the browser is in the background; the native app
 * (later) will track in the background.
 */
export function RunnerTracker({ tripId }: { tripId: string }) {
  const [state, setState] = useState<"off" | "on" | "denied" | "unsupported">("off");
  const last = useRef(0);
  useEffect(() => {
    if (!("geolocation" in navigator)) { setState("unsupported"); return; }
    let lock: { release(): Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setState("on");
        if (Date.now() - last.current < 15_000) return;
        last.current = Date.now();
        const c = pos.coords;
        fetch(`/api/trips/${tripId}/location`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: c.latitude, lng: c.longitude, accuracy: c.accuracy, heading: c.heading, speed: c.speed }),
        }).catch(() => {});
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? "denied" : "off"),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
    return () => { navigator.geolocation.clearWatch(id); lock?.release().catch(() => {}); };
  }, [tripId]);
  if (state === "on") return <div className="alert info">📍 Sharing your location with your customers while this trip is active. Keep this page open.</div>;
  if (state === "denied") return <div className="alert warn">Location is off. Allow location for this site so customers can see where their order is.</div>;
  if (state === "unsupported") return null;
  return <div className="alert info">📍 Turning on location sharing…</div>;
}

/** "I'm at the store": records GPS (if allowed) and locks the trip's orders. */
export function ArriveButton({ action }: { action: (fd: FormData) => void | Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action}>
      <input type="hidden" name="lat" />
      <input type="hidden" name="lng" />
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          const f = formRef.current!;
          const send = () => f.requestSubmit();
          if (!("geolocation" in navigator)) return send();
          navigator.geolocation.getCurrentPosition(
            (p) => { (f.elements.namedItem("lat") as HTMLInputElement).value = String(p.coords.latitude); (f.elements.namedItem("lng") as HTMLInputElement).value = String(p.coords.longitude); send(); },
            () => send(),
            { enableHighAccuracy: true, timeout: 10_000 },
          );
        }}
      >
        {busy ? "Checking in…" : "I'm at the store (locks orders)"}
      </button>
    </form>
  );
}

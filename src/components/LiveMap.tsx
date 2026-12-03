"use client";
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

type Loc = { active: boolean; latest?: { lat: number; lng: number; at: string } | null; trail?: [number, number][]; store?: { lat: number; lng: number } | null };

/** Customer's view of their runner: OpenStreetMap tiles (free), refreshed every 10 seconds. */
export function LiveMap({ orderId, height = 240 }: { orderId: string; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState<Loc | null>(null);
  useEffect(() => {
    let stop = false;
    let map: import("leaflet").Map | null = null;
    let L: typeof import("leaflet") | null = null;
    let marker: import("leaflet").CircleMarker | null = null;
    let line: import("leaflet").Polyline | null = null;
    let fitted = false;
    async function tick() {
      const r = await fetch(`/api/orders/${orderId}/location`, { cache: "no-store" }).catch(() => null);
      if (!r?.ok || stop) return;
      const d = (await r.json()) as Loc;
      setInfo(d);
      if (!d.latest || !el.current) return;
      if (!L) L = (await import("leaflet")).default;
      if (!map) {
        map = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([d.latest.lat, d.latest.lng], 15);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
        if (d.store) L.circleMarker([d.store.lat, d.store.lng], { radius: 6, color: "#7a1f3d", fillColor: "#FFC72C", fillOpacity: 1 }).addTo(map).bindTooltip("Store");
      }
      const pos: [number, number] = [d.latest.lat, d.latest.lng];
      if (!marker) marker = L.circleMarker(pos, { radius: 9, color: "#fff", weight: 3, fillColor: "#e85d9a", fillOpacity: 1 }).addTo(map).bindTooltip("Your runner");
      else marker.setLatLng(pos);
      if (!line) line = L.polyline(d.trail ?? [], { color: "#e85d9a", weight: 3, opacity: 0.6 }).addTo(map);
      else line.setLatLngs(d.trail ?? []);
      if (!fitted) { map.setView(pos, 15); fitted = true; } else map.panTo(pos);
    }
    tick();
    const t = setInterval(tick, 10_000);
    return () => { stop = true; clearInterval(t); map?.remove(); };
  }, [orderId]);
  if (info && !info.active) return null;
  const ago = info?.latest ? Math.round((Date.now() - new Date(info.latest.at).getTime()) / 60_000) : null;
  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div ref={el} style={{ height: info?.latest ? height : 0 }} />
      <div className="muted" style={{ padding: "8px 12px", fontSize: 13 }}>
        {info?.latest ? `📍 Runner location · updated ${ago! <= 0 ? "just now" : `${ago} min ago`}` : "📍 Your runner's location shows here once they head out."}
      </div>
    </div>
  );
}

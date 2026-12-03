"use client";
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { LiveRunner } from "@/lib/admin/live";

/** Dark live map of runners on active trips. */
export function AdminMap({ initial, height = 360, focus }: { initial: LiveRunner[]; height?: number; focus?: { lat: number; lng: number } | null }) {
  const el = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(initial.length);
  useEffect(() => {
    let stop = false;
    let map: import("leaflet").Map | null = null;
    let layer: import("leaflet").LayerGroup | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (stop || !el.current) return;
      map = L.map(el.current, { zoomControl: false, attributionControl: true }).setView(focus ? [focus.lat, focus.lng] : [39.8, -98.6], focus ? 14 : 4);
      // OpenStreetMap tiles (free, no key) darkened with CSS (.tiles-dark). At scale, switch to a
      // paid tile provider (MapTiler / Stadia) to follow OSM's tile usage policy.
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap", className: "tiles-dark" }).addTo(map);
      layer = L.layerGroup().addTo(map);
      const draw = (rs: LiveRunner[]) => {
        layer!.clearLayers();
        for (const r of rs) {
          L.circleMarker([r.lat, r.lng], { radius: 8, color: "#FFC72C", weight: 2, fillColor: r.arrived ? "#FFC72C" : "#e85d9a", fillOpacity: 0.95 })
            .bindTooltip(`${r.runner} → ${r.destination} · ${r.orders} order${r.orders === 1 ? "" : "s"}${r.arrived ? " · at store" : ""}`)
            .addTo(layer!);
        }
        if (!focus && rs.length) map!.fitBounds(L.latLngBounds(rs.map((r) => [r.lat, r.lng] as [number, number])).pad(0.3), { maxZoom: 14 });
        if (focus) L.circleMarker([focus.lat, focus.lng], { radius: 8, color: "#fff", weight: 2, fillColor: "#e85d9a", fillOpacity: 1 }).addTo(layer!);
        setCount(rs.length);
      };
      draw(initial);
      if (focus) return;
      const t = setInterval(async () => {
        const r = await fetch("/api/admin/live", { cache: "no-store" }).catch(() => null);
        if (r?.ok && !stop) draw(await r.json());
      }, 15_000);
      (map as unknown as { _t: ReturnType<typeof setInterval> })._t = t;
    })();
    return () => {
      stop = true;
      if (map) { clearInterval((map as unknown as { _t?: ReturnType<typeof setInterval> })._t); map.remove(); }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", background: "#111" }}>
      <div ref={el} style={{ height }} />
      {!focus && <div className="map-badge">{count} runner{count === 1 ? "" : "s"} live</div>}
    </div>
  );
}

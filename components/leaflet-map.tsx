"use client";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import type { Live } from "@/lib/client";
import { buses } from "@/lib/positions";
import type { Network } from "@/lib/types";

type Path = { points: [number, number][]; color: string; stops: number[] };
type Props = { network: Network; live: Live; now: number; path?: Path; line?: number };

export default function LeafletMap({ network, live, now, path, line }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const router = useRouter();

  useEffect(() => {
    const m = L.map(box.current!, { preferCanvas: true, scrollWheelZoom: !path }).setView([46.5802, 0.3404], 14);
    map.current = m;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    const known = markers.current;
    return () => { m.remove(); known.clear(); map.current = null; };
    // La carte n'est créée qu'une fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current!;
    const layer = L.layerGroup().addTo(m);
    if (path) {
      const shape = L.polyline(path.points, { color: path.color, weight: 6 });
      L.polyline(path.points, { color: "#04262c", weight: 9, opacity: 0.55 }).addTo(layer);
      shape.addTo(layer);
      m.fitBounds(shape.getBounds(), { padding: [20, 20] });
    }
    for (const s of path ? path.stops.map((i) => network.stops[i]) : network.stops)
      L.circleMarker([s.lat, s.lon], { radius: path ? 5 : 6, color: "#00525e", weight: 2, fillColor: "#fff", fillOpacity: 1 })
        .bindTooltip(escape(s.name))
        .on("click", () => router.push(`/arret?id=${s.slug}`))
        .addTo(layer);
    return () => { layer.remove(); };
  }, [network, path, router]);

  const list = useMemo(
    () => (live.rt ? buses(network, live.rt, now).filter((b) => line === undefined || b.line === line) : []),
    [network, live.rt, now, line],
  );
  useEffect(() => {
    const known = markers.current;
    const seen = new Set(list.map((b) => b.id));
    for (const [id, marker] of known) if (!seen.has(id)) { marker.remove(); known.delete(id); }
    for (const b of list) {
      const l = network.lines[b.line];
      const text = `Ligne ${escape(l.short)}${b.next ? `, prochain arrêt ${escape(b.next)}` : ""}${b.estimated ? "<br>Position estimée" : ""}`;
      const old = known.get(b.id);
      if (old) { old.setLatLng([b.lat, b.lon]).setPopupContent(text); continue; }
      const icon = L.divIcon({
        className: "bus", iconSize: [34, 24],
        html: `<span style="background:${l.color};color:${l.text}">${escape(l.short)}</span>`,
      });
      known.set(b.id, L.marker([b.lat, b.lon], { icon, zIndexOffset: 1000, title: `Bus ligne ${l.short}` }).bindPopup(text).addTo(map.current!));
    }
  }, [list, network]);

  return (
    <>
      <div className="map" ref={box} />
      <p className="muted map-note">
        {live.status === "down" ? "Direct indisponible : les bus ne s'affichent pas."
          : live.status === "loading" ? "Connexion au direct…"
          : list.length ? `${list.length} bus en route. Position estimée d'après le direct aux arrêts.`
          : "Aucun bus en route pour le moment."}
      </p>
    </>
  );
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

"use client";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePaths, usePosition, type Live } from "@/lib/client";
import type { Point } from "@/lib/geo";
import { category } from "@/lib/lines";
import { buses, tripRoute, type Bus } from "@/lib/positions";
import type { Network, Stop } from "@/lib/types";

export type MapProps = {
  network: Network;
  live: Live;
  now: number;
  /** Tracés à dessiner et à cadrer. */
  lines?: { points: Point[]; color: string }[];
  /** Arrêts à montrer ; tous par défaut. */
  stops?: number[];
  show?: (bus: Bus) => boolean;
  /** Arrêt sur lequel ouvrir la carte. */
  focus?: string;
};

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const sign = (size: number) =>
  L.divIcon({
    className: "stop-sign",
    iconSize: [size, size * 1.35],
    iconAnchor: [size / 2, size * 1.35],
    popupAnchor: [0, -size * 1.2],
    html: `<svg viewBox="0 0 20 27" aria-hidden="true"><path d="M10 18v8.500" stroke="#04262c" stroke-width="2" stroke-linecap="round"/><rect x="1" y="1" width="18" height="18" rx="4.500" fill="#00525e" stroke="#fff" stroke-width="1.500"/><path d="M5.500 6.200A1.700 1.700 0 0 1 7.200 4.500h5.600a1.700 1.700 0 0 1 1.700 1.700V14h-1v1.300h-1.800V14H8.300v1.300H6.500V14h-1z" fill="#fff"/><path d="M7 6.300h6v3.700H7z" fill="#00525e"/><circle cx="7.500" cy="12" r=".8" fill="#00525e"/><circle cx="12.500" cy="12" r=".8" fill="#00525e"/></svg>`,
  });
const [big, small] = [sign(24), sign(18)];

/** De loin, seuls les arrêts les mieux desservis restent, sinon la carte est illisible. */
const minLines = (zoom: number) => (zoom >= 15 ? 0 : zoom >= 14 ? 2 : zoom >= 13 ? 4 : 8);

export default function LeafletMap({ network, live, now, lines, stops, show, focus }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const router = useRouter();
  const paths = usePaths();
  const position = usePosition();
  const [selected, setSelected] = useState<string>();
  const framed = useRef(false);

  useEffect(() => {
    const m = L.map(box.current!, { scrollWheelZoom: !lines }).setView([46.5802, 0.3404], 15);
    map.current = m;
    m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    // Le glissement des bus est coupé pendant un zoom, sinon ils traversent la carte.
    const still = () => box.current?.classList.add("zooming");
    const move = () => requestAnimationFrame(() => box.current?.classList.remove("zooming"));
    m.on("zoomstart", still).on("zoomend", move);
    m.on("click", () => setSelected(undefined));
    const known = markers.current;
    return () => { m.remove(); known.clear(); map.current = null; framed.current = false; };
    // La carte n'est créée qu'une fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arrêts : seulement ceux à l'écran, pour rester fluide.
  useEffect(() => {
    const m = map.current!;
    const layer = L.layerGroup().addTo(m);
    const shown = new Map<Stop, L.Marker>();
    const wanted = stops ? [...new Set(stops)].map((i) => network.stops[i]) : network.stops;
    const usual = new Map(wanted.map((s) => [s, s.lines.filter((i) => category(network.lines[i]) !== "Scolaires").length]));
    const popup = (s: Stop) => {
      const el = document.createElement("div");
      el.className = "stop-popup";
      const badges = s.lines.map((i) => network.lines[i]).filter((l) => category(l) !== "Scolaires").slice(0, 10)
        .map((l) => `<span class="badge" style="background:${l.color};color:${l.text}">${escape(l.short)}</span>`).join("");
      el.innerHTML = `<strong>${escape(s.name)}</strong><div class="badges">${badges}</div><p><a href="/arret?id=${s.slug}">Prochains bus</a><a href="/itineraire?de=ici&vers=${s.slug}">Y aller</a></p>`;
      el.addEventListener("click", (e) => {
        const a = (e.target as Element).closest("a");
        if (!a || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        router.push(a.getAttribute("href")!);
      });
      return el;
    };
    // Une ligne entière vue de loin ne garde que ses terminus.
    const ends = new Set([wanted[0], wanted.at(-1)]);
    const enough = (s: Stop, zoom: number) =>
      stops ? wanted.length <= 8 || zoom >= 14 || ends.has(s) : usual.get(s)! >= minLines(zoom);
    const draw = () => {
      const zoom = m.getZoom();
      const view = m.getBounds().pad(0.2);
      for (const s of wanted) {
        const visible = s.slug === focus || (view.contains([s.lat, s.lon]) && enough(s, zoom));
        const old = shown.get(s);
        const icon = zoom >= 15 || s.slug === focus ? big : small;
        if (!visible) { if (old && !old.isPopupOpen()) { old.remove(); shown.delete(s); } }
        else if (!old) shown.set(s, L.marker([s.lat, s.lon], { icon, alt: `Arrêt ${s.name}`, title: s.name }).bindPopup(() => popup(s)).addTo(layer));
        else if (old.getIcon() !== icon) old.setIcon(icon);
      }
    };
    draw();
    m.on("moveend", draw);
    const target = focus && network.stops.find((s) => s.slug === focus);
    if (target) { m.setView([target.lat, target.lon], 17, { animate: false }); shown.get(target)?.openPopup(); }
    return () => { m.off("moveend", draw); layer.remove(); };
  }, [network, stops, focus, router]);

  useEffect(() => {
    const m = map.current!;
    const layer = L.layerGroup().addTo(m);
    const drawn = lines?.filter((l) => l.points.length > 1) ?? [];
    for (const l of drawn) L.polyline(l.points, { color: "#04262c", weight: 9, opacity: 0.55, interactive: false }).addTo(layer);
    for (const l of drawn) L.polyline(l.points, { color: l.color, weight: 5, interactive: false }).addTo(layer);
    if (drawn.length) {
      m.fitBounds(L.latLngBounds(drawn.flatMap((l) => l.points)), { padding: [24, 32], animate: framed.current });
      framed.current = true;
    }
    return () => { layer.remove(); };
  }, [lines]);

  const list = useMemo(
    () => (live.rt ? buses(network, live.rt, now, paths.data) : []),
    [network, live.rt, now, paths.data],
  ).filter((b) => !show || show(b));

  useEffect(() => {
    const known = markers.current;
    const seen = new Set(list.map((b) => b.id));
    for (const [id, marker] of known) if (!seen.has(id)) { marker.remove(); known.delete(id); }
    for (const b of list) {
      const l = network.lines[b.line];
      const text = `<strong>Ligne ${escape(l.short)}</strong>${b.next ? `<br>Prochain arrêt : ${escape(b.next)}` : ""}${b.estimated ? "<br>Position estimée" : ""}`;
      const old = known.get(b.id);
      if (old) { old.setLatLng([b.lat, b.lon]).setPopupContent(text); continue; }
      const icon = L.divIcon({
        className: "bus", iconSize: [38, 26],
        html: `<span style="background:${l.color};color:${l.text}">${escape(l.short)}</span>`,
      });
      const marker = L.marker([b.lat, b.lon], { icon, zIndexOffset: 1000, alt: `Bus ligne ${l.short}`, title: `Bus ligne ${l.short}` });
      known.set(b.id, marker.bindPopup(text).on("click", () => setSelected(b.id)).addTo(map.current!));
    }
  });

  // Trajet du bus touché
  const trip = selected && !lines ? live.rt?.trips[selected] : undefined;
  useEffect(() => {
    if (!trip) return;
    const points = tripRoute(network, paths.data ?? {}, trip);
    if (points.length < 2) return;
    const color = network.lines.find((l) => l.id === trip.route)?.color ?? "#00525e";
    const layer = L.layerGroup([
      L.polyline(points, { color: "#04262c", weight: 9, opacity: 0.55, interactive: false }),
      L.polyline(points, { color, weight: 5, interactive: false }),
    ]).addTo(map.current!);
    return () => { layer.remove(); };
  }, [trip, network, paths.data]);

  useEffect(() => {
    if (!position.here) return;
    const m = map.current!;
    const at: Point = [position.here.lat, position.here.lon];
    const dot = L.circleMarker(at, { radius: 8, color: "#fff", weight: 3, fillColor: "#1a73e8", fillOpacity: 1 }).bindTooltip("Vous êtes ici").addTo(m);
    m.setView(at, Math.max(m.getZoom(), 16));
    return () => { dot.remove(); };
  }, [position.here]);

  return (
    <div className="map-box">
      <div className="map" ref={box} />
      <button className="button locate" onClick={position.locate} disabled={position.busy} aria-label="Me localiser sur la carte" title="Me localiser">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>
      </button>
      {position.error && <p className="map-error" role="status">{position.error}</p>}
    </div>
  );
}

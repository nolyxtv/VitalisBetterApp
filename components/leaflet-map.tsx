"use client";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePaths } from "@/lib/hooks/data";
import { nearestAddress, pointAddress } from "@/lib/address";
import { anchorNames, readAnchors, setAnchor, useAnchors, useMapPosition, type AnchorKey } from "@/lib/hooks/device";
import { nameOf, placeOf } from "@/lib/hooks/journeys";
import type { Live } from "@/lib/hooks/live";
import { apart, type Point } from "@/lib/geo";
import { usualLines } from "@/lib/lines";
import { HERE, stopLink, tripLink } from "@/lib/links";
import { rideLink } from "@/lib/ride";
import { dayKey } from "@/lib/schedule";
import { buses, tripRoute, type Bus } from "@/lib/positions";
import type { Network, Stop } from "@/lib/types";
import { anchorIcon, pin } from "./anchor-marker";
import { busIcon, steer } from "./bus-marker";
import { Icon } from "./icons";
import { signReady, StopSign } from "./stop-layer";

type MapProps = {
  network: Network;
  live: Live;
  now: number;
  /** Tracés à dessiner et à cadrer. */
  lines?: { points: Point[]; color: string; walk?: boolean }[];
  /** Arrêts à montrer ; tous par défaut. */
  stops?: number[];
  /** Arrêts à ne jamais masquer, même serrés : montée et descente. */
  keep?: number[];
  show?: (bus: Bus) => boolean;
  /** Arrêt sur lequel ouvrir la carte. */
  focus?: string;
  /** Course que la carte garde au centre. */
  follow?: string;
  /** Adresse d'arrivée, à cadrer avec les tracés. */
  goal?: { name: string; lat: number; lon: number };
};

const anchorKeys = Object.keys(anchorNames) as AnchorKey[];

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Une bulle s'ouvre à l'écart des boutons de zoom. */
const clear: L.PopupOptions = { autoPanPaddingTopLeft: [56, 12], autoPanPaddingBottomRight: [12, 12] };

/** De loin, seuls les arrêts les mieux desservis restent, puis seulement les bus. */
const minLines = (zoom: number) => (zoom >= 15 ? 0 : zoom >= 14 ? 2 : zoom >= 13 ? 4 : Infinity);
/** Écart minimal entre deux arrêts, en pixels : un panneau en fait 22. De près, tous sont là. */
const spacing = (zoom: number) => (zoom >= 17 ? 0 : zoom >= 16 ? 36 : zoom >= 15 ? 52 : 64);

export default function LeafletMap({ network, live, now, lines, stops, show, focus, goal, follow, keep }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const router = useRouter();
  const go = useRef(router.push);
  go.current = router.push;
  const paths = usePaths();
  const position = useMapPosition();
  /** Position demandée par un toucher : sinon, ni erreur ni mouvement de la carte. */
  const [asked, setAsked] = useState(false);
  /** Faux tant que la carte doit encore se centrer sur la position demandée. */
  const centred = useRef(true);
  const [selected, setSelected] = useState<string>();
  // Bus touché : son trajet, et ses seuls arrêts.
  const trip = selected && !lines ? live.rt?.trips[selected] : undefined;
  const quays = trip?.stops.map((s) => s.stop).join();
  const visible = useMemo(() => {
    if (!quays) return stops;
    const ids = quays.split(",");
    return ids.flatMap((id) => { const i = network.stops.findIndex((s) => s.ids.includes(id)); return i < 0 ? [] : [i]; });
  }, [quays, stops, network]);
  const framed = useRef(false);
  /** Arrêt demandé déjà montré : la carte n'y revient pas d'elle-même. */
  const opened = useRef<string>(undefined);
  /** Carte déplacée à la main : elle ne suit plus le bus. */
  const [loose, setLoose] = useState(false);
  const zoomed = useRef(false);
  const { anchors } = useAnchors();
  /** Lieu en cours de placement : un repère fixe reste au centre, la carte glisse dessous. */
  const [placing, setPlacing] = useState<AnchorKey>();
  const [tooFar, setTooFar] = useState(false);
  /** Repère dont la bulle doit s'ouvrir, ou se rouvrir quand il est redessiné. */
  const openPin = useRef<AnchorKey>(undefined);

  useEffect(() => {
    const m = L.map(box.current!, { scrollWheelZoom: !lines }).setView([46.5802, 0.3404], 15);
    // La carte du réseau s'ouvre là où on était, si c'est dans le secteur.
    const near = !lines && position.last && pointAddress(position.last);
    if (near) m.setView([near.lat, near.lon], 16, { animate: false });
    map.current = m;
    m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      // Pas de nouvelles tuiles au milieu d'un geste : la carte reste fluide et se précise à la fin.
      updateWhenZooming: false,
      updateWhenIdle: true,
      keepBuffer: 4,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    // Arrêts au-dessus des tracés, sous les bus.
    m.createPane("arrets").style.zIndex = "450";
    // Le glissement des bus est coupé pendant un zoom, sinon ils traversent la carte.
    const still = () => box.current?.classList.add("zooming");
    const move = () => {
      box.current?.classList.toggle("far", m.getZoom() < 14);
      requestAnimationFrame(() => box.current?.classList.remove("zooming"));
    };
    m.on("zoomstart", still).on("zoomend", move);
    m.on("click", () => setSelected(undefined));
    m.on("dragstart", () => { centred.current = true; setLoose(true); });
    // Leaflet arrête les clics faits dans une bulle : on les prend avant lui.
    m.getContainer().addEventListener("click", (e) => {
      const a = (e.target as Element).closest?.("a[data-app]");
      if (!a || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      go.current(a.getAttribute("href")!);
    }, true);
    const known = markers.current;
    return () => { m.remove(); known.clear(); map.current = null; framed.current = false; opened.current = undefined; };
    // La carte n'est créée qu'une fois.
  }, []);

  useEffect(() => {
    const m = map.current!;
    const layer = L.layerGroup().addTo(m);
    const renderer = L.canvas({ pane: "arrets", padding: 0.1 });
    const shown = new Map<Stop, L.CircleMarker>();
    const wanted = visible ? [...new Set(visible)].map((i) => network.stops[i]) : network.stops;
    const usual = new Map(wanted.map((s) => [s, usualLines(network, s).length]));
    const popup = (s: Stop) => {
      const el = document.createElement("div");
      el.className = "stop-popup";
      el.innerHTML = `<strong>${escape(s.name)}</strong><p><a href="${stopLink(s.slug)}">Prochains bus</a><a href="${tripLink({ de: HERE, vers: s.slug })}">Y aller</a></p>`;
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
    const kept = new Set(keep?.map((i) => network.stops[i]));
    const rank = (s: Stop) => (s.slug === focus || kept.has(s) ? 2 : visible && ends.has(s) ? 1 : 0);
    // Les plus utiles d'abord : ce sont eux qui restent quand la place manque.
    const ranked = [...wanted].sort((a, b) => rank(b) - rank(a) || usual.get(b)! - usual.get(a)!);
    const readable = (zoom: number) => {
      if (visible && wanted.length <= 8) return new Set(wanted);
      const some = ranked.filter((s) => rank(s) || (visible ? zoom >= 13 : usual.get(s)! >= minLines(zoom)));
      const free = new Set(apart(some.map((s) => m.project([s.lat, s.lon], zoom)), visible ? Math.min(40, spacing(zoom)) : spacing(zoom)).map((i) => some[i]));
      for (const s of some) if (rank(s) === 2) free.add(s);
      return free;
    };
    const draw = () => {
      const now = readable(m.getZoom());
      for (const s of wanted) {
        const old = shown.get(s);
        if (now.has(s)) {
          if (old) continue;
          const mark = new StopSign([s.lat, s.lon], { renderer }).bindPopup(() => popup(s), { offset: [0, -22], ...clear });
          shown.set(s, mark.addTo(layer));
        } else if (old && !old.isPopupOpen()) { layer.removeLayer(old); shown.delete(s); }
      }
    };
    draw();
    m.on("zoomend", draw);
    let alive = true;
    signReady().then(() => { if (alive) shown.forEach((mark) => mark.redraw()); });
    const target = focus && opened.current !== focus && network.stops.find((s) => s.slug === focus);
    if (target) { opened.current = focus; m.setView([target.lat, target.lon], 17, { animate: false }); shown.get(target)?.openPopup(); }
    return () => { alive = false; m.off("zoomend", draw); layer.remove(); renderer.remove(); };
  }, [network, visible, keep, focus, router]);

  useEffect(() => {
    const m = map.current!;
    const layer = L.layerGroup().addTo(m);
    const drawn = lines?.filter((l) => l.points.length > 1) ?? [];
    for (const l of drawn) if (!l.walk) L.polyline(l.points, { color: "#04262c", weight: 9, opacity: 0.55, interactive: false }).addTo(layer);
    for (const l of drawn) L.polyline(l.points, { color: l.color, weight: 5, dashArray: l.walk ? "1 9" : undefined, interactive: false }).addTo(layer);
    // Départ et arrivée à pied : à l'écart des boutons de la carte.
    const walks = !!goal || drawn.some((l) => l.walk);
    const at: Point[] = goal ? [[goal.lat, goal.lon]] : [];
    if (goal) {
      L.circleMarker(at[0], { radius: 9, color: "#fff", weight: 3, fillColor: "#04262c", fillOpacity: 1 }).bindTooltip(escape(goal.name)).addTo(layer);
    }
    // Déjà centrée sur le bus suivi : les tracés arrivés après ne la déplacent pas.
    if (drawn.length && !zoomed.current) {
      m.fitBounds(L.latLngBounds([...drawn.flatMap((l) => l.points), ...at]), { paddingTopLeft: walks ? [56, 32] : [24, 32], paddingBottomRight: walks ? [72, 40] : [24, 32], animate: framed.current });
      framed.current = true;
    }
    return () => { layer.remove(); };
  }, [lines, goal]);

  const all = useMemo(() => (live.rt ? buses(network, live.rt, now, paths) : []), [network, live.rt, now, paths]);
  const filter = useRef(show);
  filter.current = show;

  // Seuls les bus à l'écran sont sur la carte.
  useEffect(() => {
    const m = map.current!;
    const known = markers.current;
    const place = () => {
      const view = m.getBounds().pad(0.15);
      const list = all.filter((b) => (!filter.current || filter.current(b)) && view.contains([b.lat, b.lon]));
      const seen = new Set(list.map((b) => b.id));
      for (const [id, marker] of known) if (!seen.has(id)) { marker.remove(); known.delete(id); }
      for (const b of list) {
        const l = network.lines[b.line];
        const text = `<strong>Ligne ${escape(l.short)}</strong>${b.next ? `<br>Prochain arrêt : ${escape(b.next)}` : ""}${b.estimated ? "<br>Position estimée" : ""}${b.trip && b.trip !== follow ? `<br><a data-app class="button primary" href="${escape(rideLink({ trip: b.trip, day: live.rt?.trips[b.trip]?.date ?? dayKey(now) }))}">Suivre ce bus</a>` : ""}`;
        const old = known.get(b.id);
        if (old) {
          if (!old.getLatLng().equals([b.lat, b.lon])) old.setLatLng([b.lat, b.lon]);
          if (old.getPopup()?.getContent() !== text) old.setPopupContent(text);
          steer(old, b);
          continue;
        }
        const marker = L.marker([b.lat, b.lon], { icon: busIcon(l), zIndexOffset: 1000, alt: `Bus ligne ${l.short}`, title: `Bus ligne ${l.short}` });
        known.set(b.id, marker.bindPopup(text, clear).on("click", () => setSelected(b.id)).addTo(m));
        steer(marker, b);
      }
    };
    place();
    m.on("moveend", place);
    return () => { m.off("moveend", place); };
  }, [all, network]);

  const target = follow ? all.find((b) => b.trip === follow) : undefined;
  useEffect(() => {
    if (!target || loose) return;
    const m = map.current!;
    // Le zoom choisi ensuite par la personne est gardé.
    m.setView([target.lat, target.lon], zoomed.current ? m.getZoom() : 15);
    zoomed.current = true;
  }, [target?.lat, target?.lon, loose]);

  // Trajet du bus touché
  useEffect(() => {
    if (!trip) return;
    const points = tripRoute(network, paths ?? {}, trip);
    if (points.length < 2) return;
    const color = network.lines.find((l) => l.id === trip.route)?.color ?? "#00525e";
    const layer = L.layerGroup([
      L.polyline(points, { color: "#04262c", weight: 9, opacity: 0.55, interactive: false }),
      L.polyline(points, { color, weight: 5, interactive: false }),
    ]).addTo(map.current!);
    return () => { layer.remove(); };
  }, [trip, network, paths]);

  const anchorAt = (key: AnchorKey) => {
    const place = placeOf(network, anchors[key] ?? "");
    return place && ("stop" in place ? network.stops[place.stop] : place);
  };
  const startPlacing = (key: AnchorKey) => {
    const m = map.current!;
    m.closePopup();
    setSelected(undefined);
    setTooFar(false);
    setPlacing(key);
    centred.current = true;
    const at = anchorAt(key);
    if (at) m.setView([at.lat, at.lon], Math.max(m.getZoom(), 17));
  };
  const place = (key: AnchorKey) => {
    const { lat, lng: lon } = map.current!.getCenter();
    const point = pointAddress({ lat, lon });
    if (!point) return setTooFar(true);
    centred.current = true;
    openPin.current = key;
    setPlacing(undefined);
    setAnchor(key, point.id);
    // Le point est gardé tout de suite ; son adresse arrive après, s'il n'a pas changé entre-temps.
    nearestAddress(point, AbortSignal.timeout(8000)).then((name) => {
      const named = name && pointAddress(point, name);
      if (named && readAnchors()[key] === point.id) setAnchor(key, named.id);
    }, () => { /* sans réponse, le point garde son nom provisoire */ });
  };
  const start = useRef(startPlacing);
  start.current = startPlacing;

  // Maison et Travail, sur la carte du réseau seulement.
  useEffect(() => {
    if (lines) return;
    const layer = L.layerGroup().addTo(map.current!);
    const pins = new Map<AnchorKey, L.Marker>();
    for (const key of anchorKeys) {
      const slug = anchors[key];
      const at = anchorAt(key);
      if (!slug || !at || key === placing) continue;
      const el = document.createElement("div");
      el.className = "stop-popup";
      el.innerHTML = `<strong>${anchorNames[key]}</strong><span>${escape(nameOf(network, slug) ?? "")}</span><p><a data-app href="${escape(tripLink({ de: HERE, vers: slug }))}">Y aller</a><button>Déplacer</button><button>Retirer</button></p>`;
      const [shift, remove] = el.querySelectorAll("button");
      shift.addEventListener("click", () => start.current(key));
      remove.addEventListener("click", () => setAnchor(key));
      // Au-dessus des arrêts, sous les bus.
      const marker = L.marker([at.lat, at.lon], { icon: anchorIcon(key), zIndexOffset: 500, alt: anchorNames[key], title: anchorNames[key] });
      pins.set(key, marker.bindPopup(el, clear).addTo(layer));
    }
    if (openPin.current) pins.get(openPin.current)?.openPopup();
    openPin.current = undefined;
    return () => {
      for (const [key, marker] of pins) if (marker.isPopupOpen()) openPin.current = key;
      layer.remove();
    };
  }, [anchors, placing, network, lines]);

  const spot = position.here ?? position.rough;
  useEffect(() => {
    if (!spot) return;
    const m = map.current!;
    const at: Point = [spot.lat, spot.lon];
    // Le cercle montre la marge d'erreur ; trop vague, il remplace le point, qui mentirait.
    const zone = L.circle(at, { radius: spot.accuracy, color: "#1a73e8", weight: 1, fillOpacity: 0.12, interactive: false });
    const layer = L.layerGroup([zone]).addTo(m);
    if (spot === position.here) {
      L.circleMarker(at, { radius: 8, color: "#fff", weight: 3, fillColor: "#1a73e8", fillOpacity: 1 }).bindTooltip("Vous êtes ici").addTo(layer);
      // Ensuite le point avance seul : la carte reste où on l'a mise.
      if (!centred.current) m.setView(at, Math.max(m.getZoom(), 16));
      centred.current ||= spot.accuracy <= 50;
    } else if (!centred.current) m.fitBounds(zone.getBounds());
    return () => { layer.remove(); };
  }, [spot, position.here]);

  // En attendant la position du moment, le dernier point connu reste là, estompé.
  const old = position.here ? undefined : position.last;
  useEffect(() => {
    if (!old) return;
    const mark = L.circleMarker([old.lat, old.lon], { radius: 8, color: "#fff", weight: 3, opacity: 0.8, fillColor: "#1a73e8", fillOpacity: 0.5 }).bindTooltip("Dernière position connue").addTo(map.current!);
    return () => { mark.remove(); };
  }, [old]);

  return (
    <div className="map-box">
      <div className="map" ref={box} />
      <button className="button locate" onClick={() => { centred.current = false; setLoose(true); setAsked(true); position.locate(); }} disabled={asked && position.busy} aria-label="Me localiser sur la carte" title="Me localiser">
        <Icon name="locate" />
      </button>
      {!lines && !placing && (
        <button className="button locate place" onClick={() => startPlacing(anchorKeys.find((k) => !anchorAt(k)) ?? "maison")} aria-label="Placer Maison ou Travail sur la carte" title="Placer Maison ou Travail">
          <Icon name="home" />
        </button>
      )}
      {placing && (
        <>
          <span className="aim" dangerouslySetInnerHTML={{ __html: pin(placing) }} />
          <div className="placing" role="group" aria-label="Placer un lieu sur la carte">
            <div className="switch" role="group" aria-label="Lieu à placer">
              {anchorKeys.map((k) => <button key={k} aria-pressed={k === placing} onClick={() => startPlacing(k)}>{anchorNames[k]}</button>)}
            </div>
            <p role="status">{tooFar ? "Ce point est trop loin de Poitiers." : (asked && position.error) || "Déplacez la carte sous le repère."}</p>
            <div className="actions">
              <button className="button primary" onClick={() => place(placing)}>Placer ici</button>
              <button className="button" onClick={() => setPlacing(undefined)}>Annuler</button>
            </div>
          </div>
        </>
      )}
      {target && loose && <button className="button recenter" onClick={() => setLoose(false)}>Revenir au bus</button>}
      {trip && !placing && <button className="button recenter" onClick={() => { map.current?.closePopup(); setSelected(undefined); }}>Tout afficher</button>}
      {asked && position.error && !placing && <p className="map-error" role="status">{position.error}</p>}
    </div>
  );
}

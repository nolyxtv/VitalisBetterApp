"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { moved } from "../nearby";
import { remember } from "../recents";

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  addEventListener("storage", f);
  return () => { listeners.delete(f); removeEventListener("storage", f); };
};
const readRaw = (key: string) => {
  try { return localStorage.getItem(key) ?? "[]"; } catch { return "[]"; }
};

const parseList = (raw: string): string[] => {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((s) => typeof s === "string") : [];
  } catch { return []; }
};

/** Liste gardée sur l'appareil : arrêts favoris ou trajets (« départ>arrivée »). */
export function useFavorites(key: "favoris" | "trajets" = "favoris") {
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => "[]");
  const list = useMemo(() => parseList(raw), [raw]);
  const toggle = (slug: string) => {
    try {
      localStorage.setItem(key, JSON.stringify(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]));
    } catch { /* stockage refusé par le navigateur */ }
    listeners.forEach((f) => f());
  };
  return { list, toggle };
}

/** Historique, gardé sur l'appareil : arrêts et trajets consultés, du plus récent au plus ancien. */
export function useRecents() {
  const raw = useSyncExternalStore(subscribe, () => readRaw("recents"), () => "[]");
  return { list: useMemo(() => parseList(raw), [raw]), clear: forgetRecents };
}

const keepRecents = (list: string[]) => {
  try { localStorage.setItem("recents", JSON.stringify(list)); } catch { /* stockage refusé par le navigateur */ }
  listeners.forEach((f) => f());
};
const forgetRecents = () => keepRecents([]);

/** Note une consultation après deux secondes : un passage éclair ou un réglage en cours ne compte pas. */
export function useRemember(key?: string) {
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => keepRecents(remember(parseList(readRaw("recents")), key)), 2000);
    return () => clearTimeout(timer);
  }, [key]);
}

/** Lieux personnels, gardés sur l'appareil. */
export const anchorNames = { maison: "Maison", travail: "Travail" };
export type AnchorKey = keyof typeof anchorNames;

type Anchors = Partial<Record<AnchorKey, string>>;
const parseAnchors = (raw: string): Anchors => {
  try {
    const v = JSON.parse(raw) ?? {};
    return Object.fromEntries(Object.keys(anchorNames).filter((k) => typeof v[k] === "string").map((k) => [k, v[k]]));
  } catch { return {}; }
};
const readAnchors = () => parseAnchors(readRaw("reperes"));

/** Sans `slug`, le lieu est retiré. */
export function setAnchor(key: AnchorKey, slug?: string) {
  try { localStorage.setItem("reperes", JSON.stringify({ ...readAnchors(), [key]: slug })); } catch { /* stockage refusé par le navigateur */ }
  listeners.forEach((f) => f());
}

export function useAnchors() {
  const raw = useSyncExternalStore(subscribe, () => readRaw("reperes"), () => "[]");
  return { anchors: useMemo(() => parseAnchors(raw), [raw]) };
}

/** Bus suivi, pour le retrouver depuis l'accueil. */
export type Followed = { link: string; line: string; target: string; until: number };

const keepFollowed = (ride?: Followed) => {
  try { ride ? localStorage.setItem("suivi", JSON.stringify(ride)) : localStorage.removeItem("suivi"); } catch { /* stockage refusé par le navigateur */ }
  listeners.forEach((f) => f());
};
const forget = () => keepFollowed();

export function useFollowed() {
  const raw = useSyncExternalStore(subscribe, () => readRaw("suivi"), () => "[]");
  const ride = useMemo<Followed | undefined>(() => {
    try {
      const v = JSON.parse(raw);
      return typeof v?.link === "string" && v.link.startsWith("/bus?") ? v : undefined;
    } catch { return undefined; }
  }, [raw]);
  return { ride, follow: keepFollowed, stop: forget };
}

/** Garde l'écran allumé tant que `wanted`, si l'appareil le permet. */
export function useAwake(wanted: boolean) {
  useEffect(() => {
    if (!wanted || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let over = false;
    // Le navigateur rend l'écran à chaque passage en arrière-plan : on redemande au retour.
    const ask = () => {
      if (document.hidden) return;
      navigator.wakeLock.request("screen").then((l) => { if (over) l.release(); else lock = l; }, () => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => { over = true; lock?.release(); document.removeEventListener("visibilitychange", ask); };
  }, [wanted]);
}

export type Position = { lat: number; lon: number };
/** Position avec sa marge d'erreur en mètres. */
export type Fix = Position & { accuracy: number };

/** « autour » : référence des arrêts proches. « position » : dernier point connu, pour la carte. */
type SpotKey = "autour" | "position";
const readSpot = (key: SpotKey): Position | undefined => {
  try {
    const v = JSON.parse(readRaw(key));
    return Number.isFinite(v?.lat) && Number.isFinite(v?.lon) ? { lat: v.lat, lon: v.lon } : undefined;
  } catch { return undefined; }
};
/** Gardée à une dizaine de mètres près. */
const keepSpot = (key: SpotKey, at: Position): Position => {
  const spot = { lat: +at.lat.toFixed(4), lon: +at.lon.toFixed(4) };
  try { localStorage.setItem(key, JSON.stringify(spot)); } catch { /* stockage refusé par le navigateur */ }
  return spot;
};
const forgetSpots = () => {
  try { localStorage.removeItem("autour"); localStorage.removeItem("position"); } catch { /* stockage refusé par le navigateur */ }
};

/** Au-delà, la position désignerait de mauvais arrêts. */
const USABLE = 500;
/** En dessous, inutile de chercher mieux. */
const PRECISE = 30;
const PATIENCE = 20_000;
const LULL = 15_000;

const vague = (accuracy: number) =>
  `Position trop vague (à ${accuracy < 1000 ? `${Math.round(accuracy / 100) * 100} m` : `${Math.round(accuracy / 1000)} km`} près). Activez le GPS et la position exacte pour votre navigateur dans les réglages de l'appareil.`;

/**
 * Position de l'appareil, demandée seulement par `locate`. La première mesure vient souvent du réseau,
 * à des kilomètres près : on écoute le GPS se caler. `here` est assez précise pour choisir un arrêt, `rough` ne l'est pas.
 * Avec `follow`, la position suit l'appareil tant que la page est visible ; sinon l'écoute s'arrête une fois précise.
 */
export function usePosition(follow = false) {
  const [state, setState] = useState<{ here?: Fix; rough?: Fix; busy?: boolean; error?: string }>({});
  const cancel = useRef(() => {});
  useEffect(() => () => cancel.current(), []);
  const { here } = state;
  useEffect(() => { if (here) keepSpot("position", here); }, [here]);
  const locate = useCallback(() => {
    if (!navigator.geolocation) return setState({ error: "Votre navigateur ne donne pas accès à la position." });
    cancel.current();
    setState((s) => ({ here: s.here, busy: true }));
    let best: Fix | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let watch: number | undefined;
    let last = 0;
    const pause = () => { if (watch !== undefined) navigator.geolocation.clearWatch(watch); watch = undefined; };
    // Pas de GPS en arrière-plan : il viderait la batterie.
    const visible = () => { if (document.hidden) pause(); else if (watch === undefined) listen(); };
    const stop = () => { clearTimeout(timer); pause(); document.removeEventListener("visibilitychange", visible); };
    const following = () => follow && !!best && best.accuracy <= USABLE;
    const finish = (error: string) => {
      stop();
      if (!best) setState({ error });
      else if (best.accuracy > USABLE) setState({ rough: best, error: vague(best.accuracy) });
    };
    const listen = () => { watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        // Le délai court depuis la première mesure : la demande d'autorisation peut prendre du temps.
        timer ??= setTimeout(() => { if (!following()) finish(""); }, PATIENCE);
        // En suivi, toute mesure correcte compte ; une bien moins bonne attend que le GPS soit muet depuis un moment.
        const moves = following() && coords.accuracy <= USABLE && (coords.accuracy <= Math.max(50, best!.accuracy) || Date.now() - last > LULL);
        // Sinon, seul un vrai gain de précision déplace le point.
        if (best && !moves && coords.accuracy > best.accuracy * 0.7) return;
        last = Date.now();
        best = { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy };
        if (best.accuracy <= USABLE) setState({ here: best });
        if (best.accuracy <= PRECISE && !follow) stop();
      },
      // Une coupure passagère laisse le point où il est.
      (e) => (e.code !== 1 && following()) || finish(e.code === 1
        ? "Position refusée. Autorisez-la dans les réglages du navigateur."
        : "Position introuvable. Réessayez dehors ou près d'une fenêtre."),
      { enableHighAccuracy: true, timeout: PATIENCE, maximumAge: 0 },
    ); };
    if (follow) document.addEventListener("visibilitychange", visible);
    listen();
    cancel.current = stop;
  }, [follow]);
  return { ...state, locate };
}

/** Position déjà autorisée : inutile de demander un geste de plus. Refusée : on ne garde rien. Avec `ask`, elle est demandée d'office. */
function useGranted(locate: () => void, denied: () => void, ask = false) {
  const refuse = useRef(denied);
  refuse.current = denied;
  useEffect(() => {
    let alive = true;
    if (ask) locate();
    navigator.permissions?.query({ name: "geolocation" }).then((p) => {
      if (!alive) return;
      if (p.state === "granted" && !ask) locate();
      if (p.state === "denied") { forgetSpots(); refuse.current(); }
    }, () => {});
    return () => { alive = false; };
  }, [locate, ask]);
}

/**
 * Position pour une carte, cherchée dès l'arrivée avec `ask`. `last` : dernier point connu, gardé sur l'appareil, à montrer en attendant `here`.
 * À n'utiliser que côté navigateur.
 */
export function useMapPosition(ask: boolean) {
  const position = usePosition(true);
  const { here, locate } = position;
  const [last, setLast] = useState(() => readSpot("position"));
  useEffect(() => { if (here) setLast(here); }, [here]);
  useGranted(locate, () => setLast(undefined), ask);
  return { ...position, last };
}

/**
 * Position de référence pour les arrêts proches : celle de la dernière fois, gardée sur l'appareil,
 * jusqu'à un vrai déplacement. `sure` : la position du moment l'a confirmée. À n'afficher que côté navigateur.
 */
export function useNearSpot() {
  const [spot, setSpot] = useState(() => readSpot("autour"));
  const { here, busy, error, locate } = usePosition(true);
  useGranted(locate, () => setSpot(undefined));
  useEffect(() => {
    if (here && (!spot || moved(spot, here))) setSpot(keepSpot("autour", here));
  }, [here, spot]);
  return { spot, sure: !!here, busy, error, locate };
}

"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  addEventListener("storage", f);
  return () => { listeners.delete(f); removeEventListener("storage", f); };
};
const readRaw = (key: string) => {
  try { return localStorage.getItem(key) ?? "[]"; } catch { return "[]"; }
};

/** Liste gardée sur l'appareil : arrêts favoris ou trajets (« départ>arrivée »). */
export function useFavorites(key: "favoris" | "trajets" = "favoris") {
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => "[]");
  const list = useMemo<string[]>(() => {
    try {
      const v = JSON.parse(raw);
      return Array.isArray(v) ? v.filter((s) => typeof s === "string") : [];
    } catch { return []; }
  }, [raw]);
  const toggle = (slug: string) => {
    try {
      localStorage.setItem(key, JSON.stringify(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]));
    } catch { /* stockage refusé par le navigateur */ }
    listeners.forEach((f) => f());
  };
  return { list, toggle };
}

/** Lieux personnels, gardés sur l'appareil. */
export const anchorNames = { maison: "Maison", travail: "Travail" };
export type AnchorKey = keyof typeof anchorNames;

export function useAnchors() {
  const raw = useSyncExternalStore(subscribe, () => readRaw("reperes"), () => "[]");
  const anchors = useMemo<Partial<Record<AnchorKey, string>>>(() => {
    try {
      const v = JSON.parse(raw) ?? {};
      return Object.fromEntries(Object.keys(anchorNames).filter((k) => typeof v[k] === "string").map((k) => [k, v[k]]));
    } catch { return {}; }
  }, [raw]);
  const set = (key: AnchorKey, slug?: string) => {
    try { localStorage.setItem("reperes", JSON.stringify({ ...anchors, [key]: slug })); } catch { /* stockage refusé par le navigateur */ }
    listeners.forEach((f) => f());
  };
  return { anchors, set };
}

export type Position = { lat: number; lon: number };
/** Position avec sa marge d'erreur en mètres. */
export type Fix = Position & { accuracy: number };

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

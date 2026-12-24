"use client";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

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

export type Position = { lat: number; lon: number };

/** Position de l'appareil, demandée seulement par `locate`. */
export function usePosition() {
  const [state, setState] = useState<{ here?: Position; busy?: boolean; error?: string }>({});
  const locate = useCallback(() => {
    if (!navigator.geolocation) return setState({ error: "Votre navigateur ne donne pas accès à la position." });
    setState((s) => ({ here: s.here, busy: true }));
    navigator.geolocation.getCurrentPosition(
      (p) => setState({ here: { lat: p.coords.latitude, lon: p.coords.longitude } }),
      (e) =>
        setState({
          error: e.code === 1
            ? "Position refusée. Autorisez-la dans les réglages du navigateur."
            : "Position introuvable. Réessayez dehors ou près d'une fenêtre.",
        }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }, []);
  return { ...state, locate };
}

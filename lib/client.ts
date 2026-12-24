"use client";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { REFRESH } from "./feed";
import type { LineDetail, Network, Realtime, StopTimes } from "./types";

export type Loaded<T> = { data?: T; error?: "missing" | "network"; retry: () => void };

async function json(url: string) {
  const res = await fetch(url);
  if (res.status === 404) throw new Error("missing");
  if (!res.ok) throw new Error("network");
  return res.json();
}

function useLoad<T>(key: string | undefined, load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ key?: string; data?: T; error?: "missing" | "network" }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (key === undefined) return;
    let alive = true;
    load().then(
      (data) => alive && setState({ key, data }),
      (e) => alive && setState({ key, error: e.message === "missing" ? "missing" : "network" }),
    );
    return () => { alive = false; };
    // `load` ne dépend que de `key`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  const retry = useCallback(() => { setState({}); setAttempt((n) => n + 1); }, []);
  return state.key === key ? { data: state.data, error: state.error, retry } : { retry };
}

// Le réseau est partagé par toutes les pages.
let network: Promise<Network> | undefined;
const getNetwork = () =>
  (network ??= json("/data/network.json").catch((e) => {
    network = undefined;
    throw e;
  }));
export const useNetwork = () => useLoad<Network>("network", getNetwork);

/** Fichier lié au réseau : ses indices n'ont de sens qu'avec la même version. */
async function detail<T>(path: string): Promise<T> {
  const [net, file] = await Promise.all([getNetwork(), json(path)]);
  if (file.v === net.version) return file;
  // Horaires mis à jour pendant la visite : on repart sur un ensemble cohérent, une seule fois.
  if (navigator.onLine && sessionStorage.getItem("reload") !== file.v) {
    sessionStorage.setItem("reload", file.v);
    location.reload();
  }
  throw new Error("network");
}
export const useStopTimes = (slug?: string) => useLoad<StopTimes>(slug, () => detail(`/data/stops/${slug}.json`));
export const useLine = (slug?: string) => useLoad<LineDetail>(slug, () => detail(`/data/lines/${slug}.json`));

/** Heure courante en secondes, rafraîchie toutes les 5 s. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const tick = () => setNow(Date.now() / 1000);
    const id = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return now;
}

export type Live = { status: "loading" | "ok" | "down"; rt?: Realtime };

/** Temps réel, redemandé toutes les 30 s tant que la page est visible. `stops` limite le flux à ces quais. */
export function useRealtime(now: number, stops?: string[]): Live {
  const query = stops && stops.join(",");
  const [state, setState] = useState<{ query?: string; rt?: Realtime; at: number; failed: boolean }>({ at: 0, failed: false });
  useEffect(() => {
    if (query === "") return;
    let alive = true;
    let last = 0;
    const load = async () => {
      if (document.hidden) return;
      last = Date.now();
      try {
        const rt: Realtime = await json("/api/realtime" + (query === undefined ? "" : `?stops=${encodeURIComponent(query)}`));
        if (alive) setState({ query, rt, at: Date.now() / 1000, failed: false });
      } catch {
        if (alive) setState((s) => ({ ...s, failed: true }));
      }
    };
    const visible = () => Date.now() - last > 10_000 && load();
    load();
    const id = setInterval(load, REFRESH * 1000);
    document.addEventListener("visibilitychange", visible);
    addEventListener("online", load);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", visible);
      removeEventListener("online", load);
    };
  }, [query]);
  // Une coupure brève est tolérée ; ensuite on revient aux horaires théoriques.
  const fresh = state.rt && state.query === query && now - state.at < REFRESH * 3;
  return useMemo(
    () => (fresh ? { status: "ok", rt: state.rt } : { status: state.failed || (state.at && now - state.at >= REFRESH * 3) ? "down" : "loading" }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fresh, state],
  );
}

const KEY = "favoris";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  addEventListener("storage", f);
  return () => { listeners.delete(f); removeEventListener("storage", f); };
};
const readRaw = () => {
  try { return localStorage.getItem(KEY) ?? "[]"; } catch { return "[]"; }
};

export function useFavorites() {
  const raw = useSyncExternalStore(subscribe, readRaw, () => "[]");
  const list = useMemo<string[]>(() => {
    try {
      const v = JSON.parse(raw);
      return Array.isArray(v) ? v.filter((s) => typeof s === "string") : [];
    } catch { return []; }
  }, [raw]);
  const toggle = (slug: string) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]));
    } catch { /* stockage refusé par le navigateur */ }
    listeners.forEach((f) => f());
  };
  return { list, toggle };
}

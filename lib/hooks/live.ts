"use client";
import { useEffect, useMemo, useState } from "react";
import { REFRESH } from "../feed";
import type { Realtime } from "../types";
import { json } from "./data";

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
export function useRealtime(now: number, stops?: string[], wanted = true): Live {
  const query = wanted ? stops && stops.join(",") : "";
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
    // Au retour d'une pause, le direct est périmé mais pas en panne : une demande est déjà partie.
    () => (fresh ? { status: "ok", rt: state.rt } : { status: state.failed ? "down" : "loading" }),
    [fresh, state.rt, state.failed],
  );
}

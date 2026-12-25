"use client";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { addressOf } from "../address";
import { HERE } from "../links";
import { spotOf } from "../places";
import { createPlanner, walkTime, type Place, type WalkLeg } from "../planner";
import { distance } from "../schedule";
import type { Network } from "../types";
import { usePlanner } from "./data";
import { onWalks, walkOf, walkVersion, wantWalks } from "../walk";
import type { Position } from "./device";
import type { Live } from "./live";

type At = { lat: number; lon: number };

export const nameOf = (network: Network, slug: string) => (slug === HERE ? "Ma position" : (addressOf(slug) ?? spotOf(network, slug) ?? network.stops.find((s) => s.slug === slug))?.name);

export function placeOf(network: Network, slug: string, here?: Position): Place | undefined {
  if (slug === HERE) return here;
  const address = addressOf(slug);
  if (address) return { lat: address.lat, lon: address.lon };
  const wanted = spotOf(network, slug)?.stop.slug ?? slug;
  const stop = network.stops.findIndex((s) => s.slug === wanted);
  return stop < 0 ? undefined : { stop };
}

/** Au-delà, les vrais chemins à pied ne changent plus guère le choix. */
const ROUNDS = 5;

/** Extrémités d'une marche ; `ends` : départ et arrivée du trajet. */
export function walkEnds(network: Network, leg: WalkLeg, ends: [At, At]): [At, At] {
  return [leg.from === undefined ? ends[0] : network.stops[leg.from], leg.to === undefined ? ends[1] : network.stops[leg.to]];
}

/**
 * Prochains trajets, ou derniers trajets arrivant avant `by`, recalculés quand `time` ou le direct change.
 * La marche est d'abord estimée, puis les vrais chemins sont demandés et le calcul repris avec eux.
 */
export function useJourneys(network: Network | undefined, live: Live, time: number, from?: Place, to?: Place, count?: number, by?: number) {
  const planner = usePlanner(!!from && !!to);
  const rt = live.rt;
  const walks = useSyncExternalStore(onWalks, walkVersion, () => 0);
  const plan = useMemo(
    () => network && planner.data && createPlanner(network, planner.data, time, rt, (a, b) => walkOf(a, b)?.seconds),
    [network, planner.data, time, rt],
  );
  const list = useMemo(() => (plan && from && to ? plan(from, to, count, by) : undefined), [plan, from, to, count, by, walks]);
  const rounds = useRef<{ from?: Place; to?: Place; left: number }>({ left: 0 });
  useEffect(() => {
    if (!network || !from || !to || !list) return;
    if (rounds.current.from !== from || rounds.current.to !== to) rounds.current = { from, to, left: ROUNDS };
    if (rounds.current.left-- <= 0) return;
    const at = (p: Place) => ("stop" in p ? network.stops[p.stop] : p);
    const ends: [At, At] = [at(from), at(to)];
    wantWalks([
      ...(walkTime(distance(...ends)) <= 1800 ? [ends] : []),
      ...list.flatMap((j) => j.legs.flatMap((l) => (l.kind === "walk" ? [walkEnds(network, l, ends)] : []))),
    ]);
  }, [network, from, to, list]);
  return { list, error: planner.error, retry: planner.retry };
}

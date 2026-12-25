"use client";
import { useMemo } from "react";
import { addressOf } from "../address";
import { HERE } from "../links";
import { spotOf } from "../places";
import { createPlanner, type Place } from "../planner";
import type { Network } from "../types";
import { usePlanner } from "./data";
import type { Position } from "./device";
import type { Live } from "./live";

export const nameOf = (network: Network, slug: string) => (slug === HERE ? "Ma position" : (addressOf(slug) ?? spotOf(network, slug) ?? network.stops.find((s) => s.slug === slug))?.name);

export function placeOf(network: Network, slug: string, here?: Position): Place | undefined {
  if (slug === HERE) return here;
  const address = addressOf(slug);
  if (address) return { lat: address.lat, lon: address.lon };
  const wanted = spotOf(network, slug)?.stop.slug ?? slug;
  const stop = network.stops.findIndex((s) => s.slug === wanted);
  return stop < 0 ? undefined : { stop };
}

/** Prochains trajets, recalculés quand `time` ou le direct change. */
export function useJourneys(network: Network | undefined, live: Live, time: number, from?: Place, to?: Place, count?: number) {
  const planner = usePlanner(!!from && !!to);
  const rt = live.rt;
  const plan = useMemo(() => network && planner.data && createPlanner(network, planner.data, time, rt), [network, planner.data, time, rt]);
  const list = useMemo(() => (plan && from && to ? plan(from, to, count) : undefined), [plan, from, to, count]);
  return { list, error: planner.error, retry: planner.retry };
}

"use client";
import { useCallback, useEffect, useState } from "react";
import type { Paths } from "../paths";
import type { LineDetail, Network, Planner, StopTimes } from "../types";

type Problem = "missing" | "network";
type Loaded<T> = { data?: T; error?: Problem; retry: () => void };

export async function json(url: string) {
  const res = await fetch(url);
  if (res.status === 404) throw new Error("missing");
  if (!res.ok) throw new Error("network");
  return res.json();
}

// Fichiers déjà lus : revenir sur une page l'affiche aussitôt, à la même hauteur de défilement.
const memory = new Map<string, unknown>();
const pending = new Map<string, Promise<unknown>>();

function load<T>(path: string, read: () => Promise<T>): Promise<T> {
  const known = pending.get(path);
  if (known) return known as Promise<T>;
  const request = read().then(
    (data) => { memory.set(path, data); return data; },
    (e) => { pending.delete(path); throw e; },
  );
  pending.set(path, request);
  return request;
}

const NETWORK = "/data/network.json";
const getNetwork = () => load<Network>(NETWORK, () => json(NETWORK));

/** Fichier lié au réseau : ses indices n'ont de sens qu'avec la même version. */
async function detail<T>(path: string): Promise<T> {
  const [network, file] = await Promise.all([getNetwork(), json(path)]);
  if (file.v === network.version) return file;
  // Horaires mis à jour pendant la visite : on repart sur un ensemble cohérent, une seule fois.
  if (navigator.onLine && sessionStorage.getItem("reload") !== file.v) {
    sessionStorage.setItem("reload", file.v);
    location.reload();
  }
  throw new Error("network");
}

function useFile<T>(path: string | undefined): Loaded<T> {
  const [failure, setFailure] = useState<{ path: string; error: Problem }>();
  const [, refresh] = useState(0);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path || memory.has(path)) return;
    let alive = true;
    load(path, () => (path === NETWORK ? json(path) : detail(path))).then(
      () => alive && refresh((n) => n + 1),
      (e) => alive && setFailure({ path, error: e.message === "missing" ? "missing" : "network" }),
    );
    return () => { alive = false; };
  }, [path, attempt]);
  const retry = useCallback(() => { setFailure(undefined); setAttempt((n) => n + 1); }, []);
  const data = path ? (memory.get(path) as T | undefined) : undefined;
  return { data, error: !data && failure?.path === path ? failure?.error : undefined, retry };
}

export const useNetwork = () => useFile<Network>(NETWORK);
export const useStopTimes = (slug?: string) => useFile<StopTimes>(slug && `/data/stops/${slug}.json`);
export const useLine = (slug?: string) => useFile<LineDetail>(slug && `/data/lines/${slug}.json`);
export const usePlanner = (wanted = true) => useFile<Planner>(wanted ? "/data/planner.json" : undefined);
/** Tracés entre arrêts. Sans eux, la carte se contente de lignes droites. */
export const usePaths = () => useFile<{ paths: Paths }>("/data/paths.json").data?.paths;

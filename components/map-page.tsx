"use client";
import { useNetwork, useNow, useRealtime } from "@/lib/client";
import { MapView } from "./map-view";
import { Failed, Loading } from "./ui";

export function MapPage() {
  const net = useNetwork();
  const now = useNow();
  const live = useRealtime(now);
  return (
    <>
      <h1 className="sr">Carte des arrêts et des bus</h1>
      {net.error ? <Failed retry={net.retry} /> : net.data ? <MapView network={net.data} live={live} now={now} /> : <Loading />}
    </>
  );
}

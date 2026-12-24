"use client";
import { useSearchParams } from "next/navigation";
import { useNetwork } from "@/lib/hooks/data";
import { useNow, useRealtime } from "@/lib/hooks/live";
import { MapView } from "./map-view";
import { BusCount, Failed, Loading } from "./ui";

export function MapPage() {
  const focus = useSearchParams().get("arret") ?? undefined;
  const net = useNetwork();
  const now = useNow();
  const live = useRealtime(now);
  return (
    <>
      <h1 className="sr">Carte des arrêts et des bus</h1>
      {net.error && <Failed retry={net.retry} />}
      {!net.data && !net.error && <Loading />}
      {net.data && (
        <>
          <MapView network={net.data} live={live} now={now} focus={focus} />
          <BusCount network={net.data} live={live} now={now} />
        </>
      )}
    </>
  );
}

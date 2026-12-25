"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useNetwork, usePaths, usePlanner } from "@/lib/hooks/data";
import { useAwake, useFollowed } from "@/lib/hooks/device";
import { useNow, useRealtime } from "@/lib/hooks/live";
import { stopLink } from "@/lib/links";
import { route } from "@/lib/positions";
import { findRide, progress, readRides, rideLink, type Progress, type RideRef } from "@/lib/ride";
import { clock } from "@/lib/schedule";
import type { Network } from "@/lib/types";
import { MapView } from "./map-view";
import { Badge, Banner, Failed, LiveDown, LiveIcon, Loading, Notice, Views } from "./ui";

export function RidePage() {
  const text = useSearchParams().get("suivi") ?? "";
  const rides = useMemo(() => readRides(text), [text]);
  if (!rides.length) return <Notice>Ce lien de suivi n'est pas valable. Choisissez un bus depuis un arrêt ou un itinéraire.</Notice>;
  return <RideView key={`${rides[0].trip}|${rides[0].day}`} rides={rides} />;
}

const stops = (n: number) => `${n} arrêt${n > 1 ? "s" : ""}`;
const away = (time: number, now: number) => {
  const minutes = Math.floor((time - now) / 60);
  return minutes < 1 ? "moins d'1 min" : minutes < 60 ? `${minutes} min` : clock(time);
};

/** La consigne du moment : une phrase, une grande réponse, une précision. */
function order(p: Progress, network: Network, now: number): { lead: string; main: string; more: string } {
  const name = (c?: { stop: number }) => (c ? network.stops[c.stop].name : "");
  switch (p.phase) {
    case "canceled": return { lead: "Ce bus est", main: "Supprimé", more: "Cherchez un autre départ." };
    case "waiting": return {
      lead: `Votre bus passe à ${name(p.board)}`, main: p.board!.time - now >= 3600 ? `à ${clock(p.board!.time)}` : p.board!.time - now < 60 ? "maintenant" : `dans ${away(p.board!.time, now)}`,
      more: !p.started ? "Il n'est pas encore parti." : p.left === 1 ? "C'est son prochain arrêt." : `Il est à ${stops(p.left)} de vous.`,
    };
    case "next": return { lead: "Descendez au prochain arrêt", main: name(p.alight), more: `dans ${away(p.alight!.time, now)}` };
    case "here": return { lead: p.alight ? "Descendez ici" : "Terminus", main: name(p.alight) || "Tout le monde descend", more: "" };
    case "done": return { lead: "Trajet terminé", main: name(p.alight) || "Terminus", more: "" };
    default: return p.alight
      ? { lead: `Descendez à ${name(p.alight)}`, main: `dans ${stops(p.left)}`, more: `Vers ${clock(p.alight.time)}. Prochain arrêt : ${name(p.next)}` }
      : { lead: "Prochain arrêt", main: name(p.next), more: `dans ${away(p.next!.time, now)}` };
  }
}

function RideView({ rides }: { rides: RideRef[] }) {
  const [ref, ...following] = rides;
  const router = useRouter();
  const net = useNetwork();
  const planner = usePlanner();
  const paths = usePaths();
  const now = useNow();
  const live = useRealtime(now);
  const { follow, stop } = useFollowed();
  const network = net.data;
  const [view, setView] = useState<"stops" | "map">("stops");

  const ride = useMemo(() => network && planner.data && findRide(network, planner.data, ref, now, live.rt),
    // L'heure ne sert qu'à dater le direct : inutile de tout relire toutes les 5 s.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [network, planner.data, ref, live.rt]);
  const p = ride && progress(ride, now, ref);
  const active = !!p && p.phase !== "done" && p.phase !== "canceled";
  useAwake(active);

  // Gardé pour l'accueil, seulement quand une descente est choisie : c'est alors vraiment « mon » bus.
  const link = rideLink(...rides);
  const until = active && p.alight ? Math.ceil(p.alight.time / 60) * 60 + 60 : 0;
  const line = ride && network?.lines[ride.line].slug;
  const target = p?.alight && network?.stops[p.alight.stop].name;
  useEffect(() => { if (until && line && target) follow({ link, line, target, until }); }, [until, link, line, target, follow]);
  const phase = p?.phase;
  useEffect(() => {
    if (phase !== "next" && phase !== "here") return;
    navigator.vibrate?.(phase === "next" ? [200, 100, 200] : 600);
    // La consigne est en haut : on y ramène qui lisait la liste.
    scrollTo(0, 0);
  }, [phase]);

  const quays = ride?.calls.map((c) => c.quay).join();
  const lines = useMemo(
    () => (network && ride ? [{ points: route(network, paths ?? {}, ride.calls.map((c) => c.quay)), color: network.lines[ride.line].color }] : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [network, paths, quays],
  );
  const [on, off] = [p?.board?.stop, p?.alight?.stop];
  const keep = useMemo(() => [on, off].filter((i) => i !== undefined), [on, off]);
  const places = useMemo(() => ride?.calls.map((c) => c.stop) ?? [], [quays]); // eslint-disable-line react-hooks/exhaustive-deps

  if (net.error || planner.error) return <Failed retry={net.error ? net.retry : planner.retry} />;
  if (!network || !planner.data || (!ride && live.status === "loading")) return <Loading />;
  if (!ride || !p) return <><h1>Bus introuvable</h1><Notice>Cette course n'existe pas ou plus. Choisissez un autre départ.</Notice></>;

  const go = order(p, network, now);
  const urgent = p.phase === "next" || p.phase === "here";
  const from = Math.max(0, ride.calls.findIndex((c) => c.seq === (p.phase === "waiting" ? p.board : p.next)?.seq));
  const shown = p.next ? ride.calls.slice(from) : [];
  const after = following[0] && findRide(network, planner.data, following[0], now, live.rt);
  const change = after?.calls.find((c) => c.seq === following[0].board);
  const choose = (seq: number) => {
    const chosen = seq !== ref.alight;
    router.replace(rideLink({ ...ref, alight: chosen ? seq : undefined }), { scroll: false });
    if (chosen) scrollTo(0, 0);
  };

  const map = <div className="alone"><MapView network={network} live={live} now={now} lines={lines} stops={places} keep={keep} show={(b) => b.trip === ref.trip} follow={ref.trip} /></div>;
  const list = (
    <>
      <h2>{p.alight ? "Prochains arrêts" : "Où descendez-vous ?"}</h2>
      {!p.alight && <p className="muted">Touchez votre arrêt : l'app vous dira quand descendre.</p>}
      <ol className="stops ride-stops" style={{ "--line": network.lines[ride.line].color } as CSSProperties}>
        {shown.map((c) => {
          const mine = c.seq === p.alight?.seq;
          const boarding = c.seq === p.board?.seq;
          return (
            <li key={c.seq} className={mine ? "mine" : c.skipped ? "is-off" : undefined}>
              <button disabled={boarding || c.skipped} aria-pressed={mine} onClick={() => choose(c.seq)}>
                <strong>{network.stops[c.stop].name}</strong>
                <small>{c.skipped ? "Non desservi" : boarding ? "Montée" : mine ? "Descente" : clock(c.time)}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
  const quit = () => { stop(); router.push("/"); };

  return (
    <>
      <title>Mon bus · Vitaapp</title>
      <Banner>
        <div className="title">
          <h1 className="ride-title"><Badge line={network.lines[ride.line]} /> {ride.headsign}</h1>
          {active && <button className="button" onClick={quit}>Arrêter<span className="sr"> le suivi</span></button>}
        </div>
        <div className={`order ${urgent ? "urgent" : ""}`}>
          <p>{go.lead}</p>
          <strong>{go.main}{ride.live && active && <LiveIcon />}</strong>
          {go.more && <p>{go.more}</p>}
        </div>
        {/* Annoncé aux lecteurs d'écran seulement quand la consigne change. */}
        <p className="sr" role="status">{urgent ? `${go.lead} : ${go.main}` : ""}</p>
        <LiveDown live={live} />
      </Banner>
      {after && change && (
        <Link className="card next-ride" href={rideLink(...following)}>
          <Badge line={network.lines[after.line]} />
          <span><strong>Ensuite, bus vers {after.headsign}</strong><small>{after.canceled ? "Supprimé" : `À ${network.stops[change.stop].name}, ${clock(change.time)}`}</small></span>
        </Link>
      )}
      {p.alight?.skipped && active && <Notice>Votre arrêt n'est pas desservi par ce bus. Choisissez-en un autre ci-dessous.</Notice>}
      {active && shown.length > 0 && (
        <section>
          <Views label="Affichage" value={view} pick={setView} options={{ stops: "Arrêts", map: "Carte" }} />
          {view === "map" ? map : list}
          <p className="muted">{p.alight && view === "stops" && "Touchez un arrêt pour changer de descente. "}Gardez l'app ouverte : l'écran reste allumé. Position estimée d'après les horaires{ride.live ? " en direct" : ""}, regardez aussi dehors.</p>
        </section>
      )}
      {p.phase === "canceled" && p.board && <Link className="button more" href={stopLink(network.stops[p.board.stop].slug)}>Autres bus à {network.stops[p.board.stop].name}</Link>}
      {!active && <button className="button more" onClick={quit}>Fermer</button>}
    </>
  );
}

/** Rappel sur l'accueil du bus en cours de suivi. */
export function FollowedRide({ network, now }: { network: Network; now: number }) {
  const { ride } = useFollowed();
  const line = ride && network.lines.find((l) => l.slug === ride.line);
  if (!ride || !line || ride.until < now) return null;
  return (
    <Link className="card next-ride" href={ride.link}>
      <Badge line={line} />
      <span><strong>Votre bus en cours</strong><small>Descente à {ride.target}</small></span>
    </Link>
  );
}

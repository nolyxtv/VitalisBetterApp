"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { addressOf } from "@/lib/address";
import { useNetwork } from "@/lib/hooks/data";
import { useAnchors, useFavorites, usePosition, useRemember, type Position } from "@/lib/hooks/device";
import { nameOf, placeOf, useJourneys } from "@/lib/hooks/journeys";
import { useNow, useRealtime } from "@/lib/hooks/live";
import { HERE, tripLink } from "@/lib/links";
import { spots } from "@/lib/places";
import { walkOf } from "@/lib/walk";
import { REACH, walkTime, type Place } from "@/lib/planner";
import { clock, dayKey, dayStart, distance } from "@/lib/schedule";
import { JourneyCard, minutes } from "./journey";
import { StopPicker } from "./stop-picker";
import { Banner, Expired, Failed, LiveDown, Loading, Notice, Star, Walk } from "./ui";

/** Le direct ne vaut que pour les départs proches. */
const LIVE_SPAN = 2 * 3600;
/** Départs cherchés jusqu'à ce temps avant une heure d'arrivée. */
const BEFORE = 8 * 3600;

/** Heure de Poitiers au format d'un champ datetime-local. */
const localTime = (epoch: number) => dayKey(epoch).replace(/(....)(..)(..)/, "$1-$2-$3") + `T${clock(epoch)}`;

export function TripPage() {
  const params = useSearchParams();
  const router = useRouter();
  const net = useNetwork();
  const network = net.data;
  const now = useNow();
  const [de, vers, quand, pour] = [params.get("de") ?? HERE, params.get("vers") ?? "", params.get("quand") ?? "", params.get("pour") ?? ""];
  const { list: slugs } = useFavorites();
  const { list: saved, toggle } = useFavorites("trajets");
  /** Trajet dont tous les départs sont dépliés. */
  const [all, setAll] = useState<string>();
  const position = usePosition();
  const { locate } = position;
  const usesHere = !!vers && (de === HERE || vers === HERE);
  useEffect(() => { if (usesHere) locate(); }, [usesHere, locate]);

  const favorites = useMemo(() => slugs.flatMap((s) => network?.stops.find((x) => x.slug === s) ?? []), [slugs, network]);
  const chosen = /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(quand)
    ? dayStart(quand.slice(0, 10).replaceAll("-", "")) + +quand.slice(11, 13) * 3600 + +quand.slice(14, 16) * 60
    : undefined;
  // Recalcul à chaque minute, ou à chaque mise à jour du direct.
  const minute = Math.floor(now / 60) * 60;
  // « Arriver à » : on cherche en remontant depuis l'heure voulue, sans proposer de départ passé.
  const by = pour === "arrivee" ? chosen : undefined;
  const time = by !== undefined ? Math.max(minute, by - BEFORE) : (chosen ?? minute);
  const useLiveData = Math.abs(time - now) < LIVE_SPAN;
  const feed = useRealtime(now, undefined, !!vers && useLiveData);
  const from = useMemo(() => network && placeOf(network, de, position.here), [network, de, position.here]);
  const to = useMemo(() => network && placeOf(network, vers, position.here), [network, vers, position.here]);
  const goal = useMemo(() => addressOf(vers), [vers]);
  const same = de === vers || (!!from && !!to && "stop" in from && "stop" in to && from.stop === to.stop);
  // Maison et Travail ont déjà leur bouton sur l'accueil.
  const { anchors } = useAnchors();
  const known = !!network && !same && !!nameOf(network, de) && !!nameOf(network, vers);
  useRemember(known && !(de === HERE && Object.values(anchors).includes(vers)) ? `${de}>${vers}` : undefined);
  const { list, error, retry } = useJourneys(network, feed, time, same ? undefined : from, same ? undefined : to, undefined, by);

  const ends = useMemo((): [Position, Position] | undefined => {
    const spot = (p?: Place) => p && network && ("stop" in p ? network.stops[p.stop] : p);
    const [a, b] = [spot(from), spot(to)];
    return a && b ? [a, b] : undefined;
  }, [network, from, to]);
  const go = (next: Parameters<typeof tripLink>[0]) => router.replace(tripLink({ de, vers, quand, pour, ...next }), { scroll: false });
  if (net.error) return <Failed retry={net.retry} />;
  if (!network) return <Loading />;
  const key = `${de}>${vers}`;
  const target = nameOf(network, vers) ?? "";
  const [a, b] = ends ?? [];
  // Une adresse ou une position peut être loin de tout arrêt : mieux vaut le dire.
  const remote = [[from, de], [to, vers]] as const;
  const far = remote.find(([p]) => p && !("stop" in p) && !network.stops.some((s) => distance(s, p) <= REACH));
  const onFoot = a && b && !same ? (walkOf(a, b)?.seconds ?? walkTime(distance(a, b))) : Infinity;

  return (
    <>
      <title>Itinéraire · Vitaapp</title>
      <Banner>
        <div className="title">
          <h1>Itinéraire</h1>
          {target && !same && (
            <Star on={saved.includes(key)} label="Enregistrer ce trajet" toggle={() => toggle(key)} />
          )}
        </div>
        <div className="form">
          <StopPicker label="Départ" value={de} network={network} favorites={favorites} onPick={(slug) => go({ de: slug })} />
          <StopPicker label="Arrivée" value={vers} network={network} favorites={favorites} onPick={(slug) => go({ vers: slug })} />
          <button className="swap" aria-label="Inverser départ et arrivée" onClick={() => go({ de: vers || HERE, vers: de })}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 4v16m0 0-4-4m4 4 4-4M16 20V4m0 0-4 4m4-4 4 4" /></svg>
          </button>
          <div className="when">
            <div className="switch" role="group" aria-label="Quand">
              <button aria-pressed={!quand} onClick={() => go({ quand: "", pour: "" })}>Maintenant</button>
              <button aria-pressed={!!quand && !pour} onClick={() => go({ quand: quand || localTime(now), pour: "" })}>Partir à</button>
              <button aria-pressed={!!quand && !!pour} onClick={() => go({ quand: quand || localTime(now + 3600), pour: "arrivee" })}>Arriver à</button>
            </div>
            {quand && <input type="datetime-local" aria-label={pour ? "Date et heure d'arrivée" : "Date et heure de départ"} value={quand} onChange={(e) => e.target.value && go({ quand: e.target.value })} />}
          </div>
        </div>
      </Banner>
      <Expired network={network} now={time} />
      {!vers && favorites.length > 0 && (
        <section><h2>Aller à un favori</h2><div className="chips">{favorites.map((s) => <button className="button" key={s.slug} onClick={() => go({ vers: s.slug })}>{s.name}</button>)}</div></section>
      )}
      {!vers && (
        <section>
          <h2>Lieux connus</h2>
          <div className="list">
            {spots(network).filter((p) => p.id !== de).map((p) => (
              <button className="row spot" key={p.id} onClick={() => { go({ vers: p.id }); scrollTo(0, 0); }}>
                <span className="name">{p.name}</span>
                <small>Arrêt {p.stop.name}</small>
              </button>
            ))}
          </div>
        </section>
      )}
      {vers && !target && <Notice>L'arrêt d'arrivée n'existe pas ou plus.</Notice>}
      {de !== HERE && !nameOf(network, de) && <Notice>L'arrêt de départ n'existe pas ou plus.</Notice>}
      {same && <Notice>Le départ et l'arrivée sont identiques.</Notice>}
      {usesHere && position.error && <Notice action={{ label: "Réessayer", run: locate }}>{position.error} Vous pouvez aussi choisir un arrêt.</Notice>}
      {usesHere && position.busy && !position.here && <p className="muted" role="status">Recherche de votre position…</p>}
      {error && <Failed retry={retry} />}
      {from && to && !same && !error && (
        <>
          {useLiveData && <LiveDown live={feed} />}
          {onFoot <= 1800 && <p className="walk"><Walk /> {minutes(onFoot)} min à pied</p>}
          {!list && <Loading />}
          {list?.length === 0 && (far ? <Notice>Aucun arrêt à moins de {minutes(walkTime(REACH))} min à pied de « {nameOf(network, far[1])} ».</Notice> : by !== undefined ? <Notice>Aucun trajet n'arrive à temps. Essayez une heure plus tardive.</Notice>
            : <Notice>Aucun trajet en bus trouvé dans les 18 heures. Les circuits scolaires ne sont pas proposés.</Notice>)}
          {list?.slice(0, all === key ? undefined : 3).map((j) => (
            <JourneyCard key={j.legs.map((l) => (l.kind === "bus" ? l.trip : "")).join()} {...{ j, network, now, target }} live={feed} goal={goal} ends={ends!} planned={!!quand} />
          ))}
          {list && list.length > 3 && all !== key && <button className="button more" onClick={() => setAll(key)}>{by === undefined ? "Départs suivants" : "Partir plus tôt"}</button>}
        </>
      )}
    </>
  );
}

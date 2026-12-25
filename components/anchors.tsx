"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { anchorNames, setAnchor, useAnchors, type AnchorKey } from "@/lib/hooks/device";
import { nameOf } from "@/lib/hooks/journeys";
import { HERE, tripLink } from "@/lib/links";
import type { Network, Stop } from "@/lib/types";
import { anchorIcons, Tile } from "./icons";
import { StopPicker } from "./stop-picker";

const keys = Object.keys(anchorNames) as AnchorKey[];

/** Maison et Travail : un toucher donne le trajet depuis la position. */
export function Anchors({ network, favorites }: { network: Network; favorites: Stop[] }) {
  const { anchors } = useAnchors();
  const [editing, setEditing] = useState(false);
  const box = useRef<HTMLElement>(null);
  // Venu de la carte pour choisir un lieu.
  useEffect(() => {
    if (location.hash !== "#lieux") return;
    setEditing(true);
    box.current?.scrollIntoView({ block: "center" });
  }, []);
  const places = keys.map((key) => ({ key, slug: anchors[key] ?? "", name: nameOf(network, anchors[key] ?? "") }));
  const face = (key: AnchorKey, note: string) => (
    <>
      <Tile name={anchorIcons[key]} />
      <span><strong>{anchorNames[key]}</strong><small>{note}</small></span>
    </>
  );
  return (
    <section id="lieux" ref={box}>
      <div className="heading">
        <h2>Y aller</h2>
        {(editing || places.some((p) => p.name)) && <button className="button" onClick={() => setEditing(!editing)}>{editing ? "Terminé" : "Modifier"}</button>}
      </div>
      {editing ? (
        <div className="form">
          {places.map(({ key, slug, name }) => (
            <div className="anchor-edit" key={key}>
              <StopPicker label={anchorNames[key]} value={slug} network={network} favorites={favorites} own={false} onPick={(s) => setAnchor(key, s)} />
              {name && <button className="button" onClick={() => setAnchor(key)}>Retirer<span className="sr"> {anchorNames[key]}</span></button>}
            </div>
          ))}
        </div>
      ) : (
        <div className="anchors">
          {places.map(({ key, slug, name }) => name
            ? <Link className="anchor" key={key} href={tripLink({ de: HERE, vers: slug })}>{face(key, name)}</Link>
            : <button className="anchor empty" key={key} onClick={() => setEditing(true)}>{face(key, "Ajouter")}</button>)}
        </div>
      )}
    </section>
  );
}

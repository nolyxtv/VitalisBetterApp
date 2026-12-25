"use client";
import Link from "next/link";
import { useState } from "react";
import { anchorNames, useAnchors, type AnchorKey } from "@/lib/hooks/device";
import { nameOf } from "@/lib/hooks/journeys";
import { HERE, tripLink } from "@/lib/links";
import type { Network, Stop } from "@/lib/types";
import { Tile, type IconName } from "./icons";
import { StopPicker } from "./stop-picker";

const icons: Record<AnchorKey, IconName> = { maison: "home", travail: "work" };
const keys = Object.keys(anchorNames) as AnchorKey[];

/** Maison et Travail : un toucher donne le trajet depuis la position. */
export function Anchors({ network, favorites }: { network: Network; favorites: Stop[] }) {
  const { anchors, set } = useAnchors();
  const [editing, setEditing] = useState(false);
  const places = keys.map((key) => ({ key, slug: anchors[key] ?? "", name: nameOf(network, anchors[key] ?? "") }));
  const face = (key: AnchorKey, note: string) => (
    <>
      <Tile name={icons[key]} />
      <span><strong>{anchorNames[key]}</strong><small>{note}</small></span>
    </>
  );
  return (
    <section>
      <div className="heading">
        <h2>Y aller</h2>
        {(editing || places.some((p) => p.name)) && <button className="button" onClick={() => setEditing(!editing)}>{editing ? "Terminé" : "Modifier"}</button>}
      </div>
      {editing ? (
        <div className="form">
          {places.map(({ key, slug, name }) => (
            <div className="anchor-edit" key={key}>
              <StopPicker label={anchorNames[key]} value={slug} network={network} favorites={favorites} own={false} onPick={(s) => set(key, s)} />
              {name && <button className="button" onClick={() => set(key)}>Retirer<span className="sr"> {anchorNames[key]}</span></button>}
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

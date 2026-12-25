"use client";
import Link from "next/link";
import { useState } from "react";
import { anchorNames, useAnchors, type AnchorKey } from "@/lib/hooks/device";
import { nameOf } from "@/lib/hooks/journeys";
import { HERE, tripLink } from "@/lib/links";
import type { Network, Stop } from "@/lib/types";
import { StopPicker } from "./stop-picker";

const icons: Record<AnchorKey, string> = {
  maison: "M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-6h4v6",
  travail: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
};
const keys = Object.keys(anchorNames) as AnchorKey[];

/** Maison et Travail : un toucher donne le trajet depuis la position. */
export function Anchors({ network, favorites }: { network: Network; favorites: Stop[] }) {
  const { anchors, set } = useAnchors();
  const [editing, setEditing] = useState(false);
  const places = keys.map((key) => ({ key, slug: anchors[key] ?? "", name: nameOf(network, anchors[key] ?? "") }));
  const face = (key: AnchorKey, note: string) => (
    <>
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[key]} /></svg>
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

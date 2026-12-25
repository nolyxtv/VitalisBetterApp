import { normalize } from "./schedule";
import type { Network, Stop } from "./types";

/** Lieu connu, pour qui ne connaît pas les noms d'arrêt. `words` : autres mots qui doivent le trouver. */
type Known = { id: string; name: string; stop: string; words?: string };
export type Spot = { id: string; name: string; stop: Stop; words: string };

/** Du plus demandé au moins demandé. `stop` est le slug de l'arrêt le plus pratique. */
export const known: Known[] = [
  { id: "lieu-gare", name: "Gare de Poitiers", stop: "gare-passerelle", words: "train tgv sncf ter" },
  { id: "lieu-futuroscope", name: "Parc du Futuroscope", stop: "parc-du-futuroscope", words: "attraction" },
  { id: "lieu-centre", name: "Centre-ville, Notre-Dame-la-Grande", stop: "notre-dame", words: "eglise marche" },
  { id: "lieu-campus", name: "Campus universitaire", stop: "campus", words: "fac faculte universite" },
  { id: "lieu-chu", name: "CHU de Poitiers", stop: "centre-hospitalier", words: "hopital urgences miletrie" },
  { id: "lieu-arena", name: "Arena Futuroscope", stop: "arena", words: "concert salle spectacle" },
  { id: "lieu-gare-futuroscope", name: "Gare TGV du Futuroscope", stop: "gare-du-futuroscope", words: "train sncf" },
  { id: "lieu-congres", name: "Palais des congrès du Futuroscope", stop: "palais-des-congres" },
  { id: "lieu-mairie", name: "Hôtel de ville", stop: "victor-hugo", words: "mairie poitiers centre" },
  { id: "lieu-blossac", name: "Parc de Blossac", stop: "blossac", words: "jardin" },
  { id: "lieu-baptistere", name: "Baptistère Saint-Jean et cathédrale", stop: "baptistere-st-jean", words: "saint pierre musee sainte croix" },
  { id: "lieu-tap", name: "TAP, théâtre auditorium", stop: "tap", words: "spectacle concert" },
  { id: "lieu-expo", name: "Parc des expositions", stop: "parc-expo", words: "salon foire" },
  { id: "lieu-patinoire", name: "Patinoire", stop: "patinoire" },
  { id: "lieu-confort", name: "Confort Moderne", stop: "confort-moderne", words: "concert exposition" },
];

/** Lieux dont l'arrêt existe encore : les horaires changent chaque nuit. */
export const spots = (network: Network): Spot[] =>
  known.flatMap(({ words = "", ...k }) => {
    const stop = network.stops.find((s) => s.slug === k.stop);
    return stop ? [{ ...k, stop, words }] : [];
  });

export const spotOf = (network: Network, id: string) => (id.startsWith("lieu-") ? spots(network).find((s) => s.id === id) : undefined);

export function searchSpots(list: Spot[], query: string): Spot[] {
  const words = normalize(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  return list.filter((s) => {
    const parts = normalize(`${s.name} ${s.words}`).split(" ");
    return words.every((w) => parts.some((p) => p.startsWith(w)));
  });
}

/** Désigne la position de l'appareil dans l'adresse d'un itinéraire. */
export const HERE = "ici";

/** Réglage de Maison et Travail, sur l'accueil. */
export const ANCHORS = "/#lieux";

export const stopLink = (slug: string) => `/arret?id=${slug}`;
export const lineLink = (slug: string, headsign?: string) =>
  `/ligne?id=${slug}${headsign ? `&vers=${encodeURIComponent(headsign)}` : ""}`;
export const tripLink = (trip: { de?: string; vers?: string; quand?: string; pour?: string }) => {
  const query = new URLSearchParams(Object.entries(trip).filter(([, v]) => v)).toString();
  return query ? `/itineraire?${query}` : "/itineraire";
};

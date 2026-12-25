import { distance } from "./schedule";
import type { Network, Stop } from "./types";

type Spot = { lat: number; lon: number };

/** En deçà, les arrêts proches restent les mêmes : inutile de bousculer la liste. */
const STEP = 80;

/** Vrai déplacement, et non simple tremblement du GPS : il doit aussi dépasser la marge d'erreur de la mesure. */
export const moved = (from: Spot, to: Spot & { accuracy: number }) => distance(from, to) > Math.max(STEP, to.accuracy);

/** Arrêts les plus proches, avec leur distance à vol d'oiseau en mètres. */
export const nearest = (network: Network, spot: Spot, count = 4): { stop: Stop; meters: number }[] =>
  network.stops.map((stop) => ({ stop, meters: distance(spot, stop) })).sort((a, b) => a.meters - b.meters).slice(0, count);

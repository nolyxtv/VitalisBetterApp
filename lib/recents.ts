/** Consultations gardées : au-delà, la liste ne fait plus gagner de temps. */
const KEPT = 4;

const goal = (key: string) => key.split(">")[1];

/** Ajoute en tête un arrêt (son slug) ou un trajet (« départ>arrivée »). Un seul trajet par arrivée : le dernier. */
export const remember = (list: string[], key: string): string[] =>
  [key, ...list.filter((k) => k !== key && (goal(key) === undefined || goal(k) !== goal(key)))].slice(0, KEPT);

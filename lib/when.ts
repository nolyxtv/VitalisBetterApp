import { clock, dayKey, dayStart } from "./schedule";

const DAY = 86400;
/** Minutes proposées : de 5 en 5. */
export const STEP = 5;

const weekday = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short" });
const month = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", month: "short" });
const long = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" });

/** Heure de Poitiers au format AAAA-MM-JJTHH:MM, comme dans l'adresse d'un itinéraire. */
export const localTime = (epoch: number) => dayKey(epoch).replace(/(....)(..)(..)/, "$1-$2-$3") + `T${clock(epoch)}`;

/** L'inverse de `localTime` ; rien si le texte n'en est pas une. */
export function readTime(text: string): number | undefined {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(text);
  return m ? dayStart(m[1] + m[2] + m[3]) + +m[4] * 3600 + +m[5] * 60 : undefined;
}

export type Day = { key: string; top: string; number: string; month: string; full: string };

/** Jours à proposer, d'aujourd'hui au dernier jour des horaires (AAAAMMJJ). */
export function days(now: number, last: string): Day[] {
  const noon = dayStart(dayKey(now)) + DAY / 2;
  const out: Day[] = [];
  for (let i = 0; i < 90; i++) {
    const at = noon + i * DAY;
    const key = dayKey(at);
    if (i && key > last) break;
    const ms = at * 1000;
    out.push({ key, top: i === 0 ? "Auj." : i === 1 ? "Demain" : weekday.format(ms), number: String(+key.slice(6)), month: month.format(ms), full: i === 0 ? "Aujourd'hui" : i === 1 ? "Demain" : long.format(ms) });
  }
  return out;
}

/** Arrondi au choix suivant : 10:32 devient 10:35, 23:58 passe au lendemain. */
export const roundUp = (epoch: number) => Math.ceil(epoch / (STEP * 60)) * STEP * 60;

/** « Demain à 08:30 » */
export function whenLabel(epoch: number, now: number) {
  const key = dayKey(epoch);
  const full = days(now, key).find((d) => d.key === key)?.full ?? long.format(epoch * 1000);
  return `${full[0].toUpperCase()}${full.slice(1)} à ${clock(epoch)}`;
}

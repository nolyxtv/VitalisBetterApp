import assert from "node:assert/strict";
import { test } from "node:test";
import { days, localTime, readTime, roundUp, whenLabel } from "../lib/when";

const at = (text: string) => readTime(text)!;

test("date et heure : aller-retour, texte abîmé refusé", () => {
  for (const t of ["2026-12-26T10:35", "2026-07-01T00:00", "2026-03-29T12:00", "2026-10-25T23:55"]) assert.equal(localTime(at(t)), t);
  for (const bad of ["", "demain", "2026-12-26"]) assert.equal(readTime(bad), undefined);
});

test("jours proposés : jusqu'à la fin des horaires, sans trou au changement d'heure", () => {
  const list = days(at("2026-10-23T23:30"), "20261027");
  assert.deepEqual(list.map((d) => d.key), ["20261023", "20261024", "20261025", "20261026", "20261027"]);
  assert.deepEqual(list.slice(0, 2).map((d) => d.full), ["Aujourd'hui", "Demain"]);
  // Horaires expirés : aujourd'hui reste proposé.
  assert.equal(days(at("2027-03-10T08:00"), "20270228").length, 1);
});

test("heure arrondie aux 5 minutes suivantes et écrite en clair", () => {
  assert.equal(localTime(roundUp(at("2026-12-26T10:32"))), "2026-12-26T10:35");
  assert.equal(localTime(roundUp(at("2026-12-31T23:58"))), "2027-01-01T00:00");
  const now = at("2026-12-26T10:00");
  assert.equal(whenLabel(at("2026-12-27T08:30"), now), "Demain à 08:30");
  assert.equal(whenLabel(at("2026-12-30T08:30"), now), "Mercredi 30 décembre à 08:30");
});

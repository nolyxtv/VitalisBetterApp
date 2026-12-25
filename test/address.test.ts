import assert from "node:assert/strict";
import { test } from "node:test";
import { addressId, addressOf, readAddresses } from "../lib/address";

const feature = (name: string, city: string, lat: number, lon: number) => ({ geometry: { coordinates: [lon, lat] }, properties: { name, city } });

test("seules les adresses de Grand Poitiers sont gardées, sans doublon", () => {
  const list = readAddresses({ features: [
    feature("12 Rue Carnot", "Paris", 48.85, 2.35),
    feature("12 Rue Carnot", "Poitiers", 46.578, 0.339),
    feature("12 Rue Carnot", "Poitiers", 46.578, 0.339),
    feature("Chauvigny", "Chauvigny", 46.57, 0.644),
    { properties: { name: "Sans position" } },
  ] });
  assert.deepEqual(list.map((a) => a.name), ["12 Rue Carnot, Poitiers", "Chauvigny"]);
  assert.deepEqual(readAddresses({}), []);
});

test("une adresse se retrouve depuis son identifiant, un identifiant trafiqué est refusé", () => {
  const id = addressId({ name: "1 Rue A>B: bis, Poitiers", lat: 46.578, lon: 0.339 });
  assert.ok(!id.includes(">"));
  assert.deepEqual(addressOf(id), { id, name: "1 Rue A B: bis, Poitiers", lat: 46.578, lon: 0.339 });
  for (const bad of ["notre-dame", "adresse:", "adresse:x,y:Rue", "adresse:48.85,2.35:Paris"]) assert.equal(addressOf(bad), undefined);
});

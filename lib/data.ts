import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { compile, type Compiled } from "./gtfs";
import { dayKey } from "./schedule";

/** Refuse des horaires inutilisables aujourd'hui. */
export function check({ network, stops }: Compiled, now: number) {
  if (!network.lines.length || !network.stops.length || !stops.some((s) => s.times.length))
    throw new Error("GTFS vide : aucun passage");
  const today = dayKey(now);
  if (!network.to || network.to < today) throw new Error(`GTFS périmé : il s'arrête le ${network.to || "?"}`);
  if (network.from > today) throw new Error(`GTFS pas encore valable : il commence le ${network.from}`);
}

/** Convertit l'archive et écrit les JSON. Renvoie false si rien n'a changé. En cas d'erreur, les données en place restent. */
export function writeData(zip: Uint8Array, dir: string, now = Date.now() / 1000): boolean {
  const files = unzipSync(zip);
  const compiled = compile((f) => files[f] && strFromU8(files[f]));
  check(compiled, now);
  const { network, stops, lines, paths, planner } = compiled;
  const { generated: _, ...content } = network;
  network.version = createHash("sha256").update(JSON.stringify([content, stops, lines, paths, planner])).digest("hex").slice(0, 12);

  const current = join(dir, "network.json");
  if (existsSync(current) && JSON.parse(readFileSync(current, "utf8")).version === network.version) return false;

  const [next, old] = [`${dir}.new`, `${dir}.old`];
  rmSync(next, { recursive: true, force: true });
  rmSync(old, { recursive: true, force: true });
  mkdirSync(join(next, "stops"), { recursive: true });
  mkdirSync(join(next, "lines"));
  const v = network.version;
  writeFileSync(join(next, "network.json"), JSON.stringify(network));
  writeFileSync(join(next, "paths.json"), JSON.stringify({ v, paths }));
  writeFileSync(join(next, "planner.json"), JSON.stringify({ v, ...planner }));
  network.stops.forEach((s, i) => writeFileSync(join(next, "stops", `${s.slug}.json`), JSON.stringify({ v, ...stops[i] })));
  network.lines.forEach((l, i) => writeFileSync(join(next, "lines", `${l.slug}.json`), JSON.stringify({ v, ...lines[i] })));
  if (existsSync(dir)) renameSync(dir, old);
  renameSync(next, dir);
  rmSync(old, { recursive: true, force: true });
  return true;
}

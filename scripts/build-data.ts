import { join } from "node:path";
import { writeData } from "../lib/data";
import { SOURCE } from "../lib/feed";

try {
  const res = await fetch(`${SOURCE}/gtfs.zip`, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Téléchargement du GTFS : HTTP ${res.status}`);
  const changed = writeData(new Uint8Array(await res.arrayBuffer()), join(import.meta.dirname, "../public/data"));
  console.log(changed ? "Horaires mis à jour." : "Horaires déjà à jour.");
} catch (e) {
  console.error(`Échec, horaires en place conservés. ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
}

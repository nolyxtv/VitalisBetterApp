import { join } from "node:path";
import { writeData } from "../lib/data";

const URL =
  "https://data.grandpoitiers.fr/data-fair/api/v1/datasets/offre-de-transport-du-reseau-vitalis/metadata-attachments/gtfs.zip";

try {
  const res = await fetch(URL, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Téléchargement du GTFS : HTTP ${res.status}`);
  const changed = writeData(new Uint8Array(await res.arrayBuffer()), join(import.meta.dirname, "../public/data"));
  console.log(changed ? "Horaires mis à jour." : "Horaires déjà à jour.");
} catch (e) {
  console.error(`Échec, horaires en place conservés. ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
}

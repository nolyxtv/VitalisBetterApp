import type { Line } from "./types";

export const categories = ["Lignes régulières", "À la demande", "Navettes", "Scolaires"] as const;

export function category(line: Line): (typeof categories)[number] {
  if (/^flex/i.test(line.long)) return "À la demande";
  if (/^navette/i.test(line.long)) return "Navettes";
  if (/^(scolaire|primaire)/i.test(line.long)) return "Scolaires";
  return "Lignes régulières";
}

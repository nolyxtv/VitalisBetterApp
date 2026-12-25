import L from "leaflet";
import type { AnchorKey } from "@/lib/hooks/device";
import { anchorIcons, drawings } from "./icons";

/** Repère de Maison ou Travail. Sa pointe, en bas au milieu, désigne l'endroit. */
const pin = (key: AnchorKey) => `<svg viewBox="0 0 40 50" width="28" height="35" aria-hidden="true">
<path d="M20 48.500C14 40 3 31.500 3 19a17 17 0 0 1 34 0c0 12.500-11 21-17 29.500z" fill="#b8361f" stroke="#fff" stroke-width="2.500" stroke-linejoin="round"/>
<path transform="translate(8.500 7) scale(.09)" fill="#fff" d="${drawings[anchorIcons[key]][0]}"/>
</svg>`;

export const anchorIcon = (key: AnchorKey) => L.divIcon({ className: "pin", iconSize: [28, 35], iconAnchor: [14, 35], popupAnchor: [0, -30], html: pin(key) });

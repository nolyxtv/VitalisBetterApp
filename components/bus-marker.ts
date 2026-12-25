import L from "leaflet";
import type { Bus } from "@/lib/positions";
import type { Line } from "@/lib/types";

const SIZE = 56;
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Bus vu du dessus, l'avant en haut : la carte le tourne ensuite dans le sens de la rue. */
const coach = (color: string) => `<svg viewBox="0 0 28 56" width="28" height="56" aria-hidden="true">
<path d="M3.500 9H1.200v4.500M24.500 9h2.300v4.500" fill="none" stroke="#04262c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="3" y="2" width="22" height="52" rx="5.500" fill="${color}" stroke="#fff" stroke-width="2"/>
<path d="M6.500 4.200h3.200M18.300 4.200h3.200" stroke="#fff6c9" stroke-width="1.800" stroke-linecap="round"/>
<path d="M5.600 8.200Q14 4.600 22.400 8.200L21.300 14Q14 12.400 6.700 14z" fill="#04262c"/>
<path d="M8 8.600q2.400-.9 4.800-1.100L10.600 12q-1.400.1-2.500.4z" fill="#fff" opacity=".35"/>
<path d="M5.300 17.500V46M22.700 17.500V46" stroke="#04262c" stroke-width="1.700" stroke-linecap="round" stroke-dasharray="6.500 3" opacity=".75"/>
<rect x="9" y="40" width="10" height="6.500" rx="1.600" fill="#04262c" opacity=".2"/>
<path d="M7.500 50.600h13" stroke="#04262c" stroke-width="2.200" stroke-linecap="round"/>
</svg>`;

export const busIcon = (line: Line) => L.divIcon({
  className: "bus", iconSize: [SIZE, SIZE], popupAnchor: [0, -10],
  // Le numéro n'est pas dans le dessin : il reste droit, quel que soit le sens du bus.
  html: `<span class="coach">${coach(line.color)}<b class="n${Math.min(4, line.short.length)}" style="color:${line.text};--line:${line.color}">${escape(line.short)}</b></span>`,
});

/** Tourne le bus par le plus court chemin ; sans direction connue, il ne reste que son numéro. */
export function steer(marker: L.Marker, bus: Bus) {
  const body = marker.getElement()?.querySelector<HTMLElement>(".coach");
  const drawing = body?.querySelector("svg");
  if (!body || !drawing) return;
  body.classList.toggle("still", bus.heading === undefined);
  if (bus.heading === undefined) return;
  const old = body.dataset.angle === undefined ? bus.heading : +body.dataset.angle;
  const angle = Math.round(old + ((((bus.heading - old + 180) % 360) + 360) % 360) - 180);
  body.dataset.angle = String(angle);
  drawing.style.transform = `rotate(${angle}deg)`;
}

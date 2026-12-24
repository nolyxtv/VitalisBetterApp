import L from "leaflet";

const SIGN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 27" width="80" height="108"><path d="M10 18v8" stroke="#04262c" stroke-width="2" stroke-linecap="round"/><rect x="1" y="1" width="18" height="18" rx="4.500" fill="#00525e" stroke="#fff" stroke-width="1.500"/><path d="M5.500 6.200A1.700 1.700 0 0 1 7.200 4.500h5.600a1.700 1.700 0 0 1 1.700 1.700V14h-1v1.300h-1.800V14H8.300v1.300H6.500V14h-1z" fill="#fff"/><path d="M7 6.300h6v3.700H7z" fill="#00525e"/><circle cx="7.500" cy="12" r=".8" fill="#00525e"/><circle cx="12.500" cy="12" r=".8" fill="#00525e"/></svg>`;

// L'icône est convertie une seule fois en image, puis recopiée pour chaque arrêt.
let bitmap: HTMLCanvasElement | undefined;
let loading: Promise<void> | undefined;
export const signReady = () =>
  (loading ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      bitmap = document.createElement("canvas");
      [bitmap.width, bitmap.height] = [80, 108];
      bitmap.getContext("2d")!.drawImage(img, 0, 0, 80, 108);
      resolve();
    };
    img.src = `data:image/svg+xml,${encodeURIComponent(SIGN)}`;
  }));

/** Parties internes de Leaflet 1.9 dont dépend le dessin. */
type Internals = {
  _map: L.Map;
  _point: L.Point;
  _pxBounds: L.Bounds;
  _empty(): boolean;
  _renderer: { _drawing: boolean; _ctx: CanvasRenderingContext2D };
};

const width = (map: L.Map) => (map.getZoom() >= 15 ? 24 : 18);

/**
 * Arrêt dessiné sur un canevas commun. Des centaines de marqueurs Leaflet classiques
 * seraient autant d'éléments à déplacer un par un à chaque image d'un zoom.
 */
export const StopSign = L.CircleMarker.extend({
  _updateBounds(this: Internals) {
    const w = width(this._map);
    const h = w * 1.35;
    this._pxBounds = L.bounds(this._point.subtract([w / 2, h]), this._point.add([w / 2, 0]));
  },
  _updatePath(this: Internals) {
    if (!bitmap || !this._renderer._drawing || this._empty()) return;
    const { min, max } = this._pxBounds as Required<L.Bounds>;
    this._renderer._ctx.drawImage(bitmap, min.x, min.y, max.x - min.x, max.y - min.y);
  },
  _containsPoint(this: Internals, p: L.Point) {
    // Quelques pixels de marge pour le doigt
    return L.bounds(this._pxBounds.min!.subtract([5, 5]), this._pxBounds.max!.add([5, 5])).contains(p);
  },
}) as unknown as new (at: L.LatLngExpression, options?: L.CircleMarkerOptions) => L.CircleMarker;

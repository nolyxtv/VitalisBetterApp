import L from "leaflet";
import type { ExpressionSpecification, FilterSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";

/*
 * Fond de carte : données « Plan IGN » en tuiles vectorielles, dessinées ici à nos couleurs.
 * Les zooms du style valent un de moins que ceux de Leaflet.
 */
const IGN = "https://data.geopf.fr";
const CREDIT = '© <a href="https://geoservices.ign.fr/planign">IGN</a>';

const day = {
  land: "#f4f1ea", town: "#ece7dd", works: "#e6e4e6", park: "#bfe6b0", wood: "#cdeabf", sport: "#a9dfa0", school: "#f1e3f0", health: "#fbdedd", square: "#f8ecc8",
  water: "#8fd3f0", building: "#e2dacd", edge: "#d3c9b9", landmark: "#d9cbe8",
  street: "#ffffff", streetEdge: "#d8d1c5", main: "#ffe08a", mainEdge: "#e6b94d", fast: "#ffb866", fastEdge: "#e08f35", path: "#c2b39c", rail: "#a9a6b3",
  text: "#46545a", town1: "#17323a", halo: "#fffdf8", waterText: "#2b7da6", parkText: "#3c7d3a",
};
const night: typeof day = {
  land: "#12262f", town: "#162c36", works: "#1a2f39", park: "#1c4538", wood: "#173c33", sport: "#22513f", school: "#2a3046", health: "#3a2d3b", square: "#33362f",
  water: "#0c4a66", building: "#213b46", edge: "#2d4a56", landmark: "#37406a",
  street: "#3b5561", streetEdge: "#0e2029", main: "#8a7237", mainEdge: "#2c2a1c", fast: "#a86a2c", fastEdge: "#33231a", path: "#54707c", rail: "#5f7480",
  text: "#b9cbd0", town1: "#f0f7f8", halo: "#0d1f27", waterText: "#7cc6e6", parkText: "#8fcf9a",
};

/** Largeur qui double à peu près à chaque zoom, comme les vraies rues. */
const wide = (at11: number, at14: number, at18: number): ExpressionSpecification =>
  ["interpolate", ["exponential", 1.5], ["zoom"], 11, at11, 14, at14, 18, at18];

/** Catégories de rues, de la plus petite à la plus grande : débuts du code IGN, largeur, premier zoom. */
const roads = [
  { id: "petite", codes: ["NON_CLASSEE", "NON_REVETUE_CARRO"], tone: "street", size: [0.4, 2.6, 20], from: 12 },
  { id: "locale", codes: ["LOCALE", "BRET_LOCALE"], tone: "street", size: [1, 4.2, 25], from: 10 },
  { id: "regionale", codes: ["REGIONALE", "BRET_REGIONALE"], tone: "main", size: [1.6, 5.2, 28], from: 8 },
  { id: "principale", codes: ["PRINCIPALE", "BRET_PRINCIPALE"], tone: "main", size: [2.2, 6, 30], from: 6 },
  { id: "autoroute", codes: ["AUTOROU", "BRET_AUTOROU"], tone: "fast", size: [2.6, 7, 32], from: 5 },
] as const;

const symbo: ExpressionSpecification = ["to-string", ["get", "symbo"]];
const starts = (codes: readonly string[], value = symbo): FilterSpecification =>
  ["any", ...codes.map((c): ExpressionSpecification => ["==", ["slice", value, 0, c.length], c])];
const among = (key: string, values: string[]): FilterSpecification => ["in", ["get", key], ["literal", values]];

function mapStyle(dark: boolean): StyleSpecification {
  const c = dark ? night : day;
  const base = { source: "ign" };
  const fill = (id: string, layer: string, color: string, filter?: FilterSpecification, minzoom = 0): LayerSpecification =>
    ({ ...base, id, type: "fill", "source-layer": layer, minzoom, ...(filter && { filter }), paint: { "fill-color": color } });
  // Tunnels, puis sol, puis ponts. À chaque niveau, tous les contours passent sous toutes les chaussées.
  const network = ["_sou", "", "_sup"].flatMap((level): LayerSpecification[] => {
    const faint = level === "_sou" ? 0.45 : 1;
    const round = { "line-cap": level === "_sup" ? "butt" : "round", "line-join": "round" } as const;
    return [
      { ...base, id: `chemin${level}`, type: "line", "source-layer": `routier_chemin${level}`, minzoom: 14, layout: { "line-join": "round" },
        paint: { "line-color": c.path, "line-width": wide(0.4, 1, 3.5), "line-dasharray": [2, 1.4], "line-opacity": faint } },
      ...roads.map((r): LayerSpecification => ({ ...base, id: `${r.id}-bord${level}`, type: "line", "source-layer": `routier_route${level}`, minzoom: Math.max(r.from, 11), filter: starts(r.codes), layout: round,
        paint: { "line-color": c[`${r.tone}Edge`], "line-width": wide(r.size[0] + 1, r.size[1] + 1.6, r.size[2] + 2.5), "line-opacity": faint } })),
      ...roads.map((r): LayerSpecification => ({ ...base, id: `${r.id}${level}`, type: "line", "source-layer": `routier_route${level}`, minzoom: r.from, filter: starts(r.codes), layout: { ...round, "line-cap": "round" },
        paint: { "line-color": c[r.tone], "line-width": wide(r.size[0], r.size[1], r.size[2]), "line-opacity": faint } })),
      { ...base, id: `rail${level}`, type: "line", "source-layer": `ferre${level}`, minzoom: 10, paint: { "line-color": c.rail, "line-width": wide(0.8, 1.4, 3), "line-opacity": faint } },
    ];
  });
  const halo = { "text-halo-color": c.halo, "text-halo-width": 1.6 };
  const [regular, bold] = [["Source Sans Pro Semibold"], ["Source Sans Pro Bold"]];
  const kind: ExpressionSpecification = ["to-string", ["get", "txt_typo"]];
  return {
    version: 8,
    glyphs: `${IGN}/annexes/ressources/vectorTiles/fonts/{fontstack}/{range}.pbf`,
    sources: { ign: { type: "vector", tiles: [`${IGN}/tms/1.0.0/PLAN.IGN/{z}/{x}/{y}.pbf`], maxzoom: 18 } },
    layers: [
      { id: "fond", type: "background", paint: { "background-color": c.land } },
      fill("ville", "bati_zone_surf", c.town, ["==", ["get", "symbo"], "ZONE_BATI"]),
      fill("activite", "bati_zone_surf", c.works, ["==", ["get", "symbo"], "ZONE_INDUS_ACTI"]),
      fill("bois", "ocs_vegetation_surf", c.wood, starts(["ZONE_BOISEE", "ZONE_FORET", "ZONE_PEUPLERAIE"])),
      fill("place", "bati_zai", c.square, among("nature", ["Espace public Beige"]), 14),
      fill("ecole", "bati_zai", c.school, among("nature", ["Lycée", "Université", "Collège", "Enseignement primaire", "Enseignement supérieur", "Autre établissement d'enseignement"]), 13),
      fill("sante", "bati_zai", c.health, among("nature", ["Hôpital", "Etablissement hospitalier"]), 13),
      fill("parc", "bati_zai", c.park, among("nature", ["Espace public Vert", "Aire de détente", "Camping", "Parc de loisirs", "Parc zoologique"]), 11),
      fill("sport", "bati_zai", c.sport, among("nature", ["Golf", "Hippodrome", "Stade", "Autre équipement sportif", "Centre équestre"]), 13),
      fill("cimetiere", "bati_surf", c.park, starts(["CIMETIERE", "NECROPOLE"])),
      fill("terrain", "bati_surf", c.sport, among("symbo", ["TENNIS_SURF", "SPORT_INDIF_SURF", "FOOT_SURF", "MULTI_SPORT_SURF", "PISTE_SPORT_SURF"])),
      fill("eau", "hydro_surf", c.water),
      { ...base, id: "riviere", type: "line", "source-layer": "hydro_reseau", filter: starts(["COURS_D_EAU", "CANAL"]), layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.water, "line-width": wide(1, 2, 6) } },
      { ...base, id: "batiment", type: "fill", "source-layer": "bati_surf", minzoom: 13.5, filter: starts(["BATI_QQUE", "BATI_COMMERCIAL", "BATI_INDUSTRIEL", "HANGAR", "BATI_SPORTIF"]),
        paint: { "fill-color": c.building, "fill-outline-color": c.edge, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 13.5, 0, 14.5, 1] } },
      fill("monument", "bati_surf", c.landmark, starts(["BATI_PUBLIC", "BATI_GARE", "MAIRIE", "EGLISE", "CHAPELLE", "CHRETIEN", "RELIGIEUX", "MOSQUEE", "SYNAGOGUE", "CHATEAU_SURF", "MONUMENT", "ARENE"]), 13),
      fill("carrefour", "routier_surf", c.street, starts(["CARREFOUR", "SURF_ROUT"]), 14),
      ...network,
      { ...base, id: "nom-riviere", type: "symbol", "source-layer": "toponyme_hydro_lin", minzoom: 12, layout: { "symbol-placement": "line", "text-field": ["get", "texte"], "text-font": regular, "text-size": 13, "symbol-spacing": 400 }, paint: { "text-color": c.waterText, ...halo } },
      { ...base, id: "nom-rue", type: "symbol", "source-layer": "toponyme_routier_odonyme_lin", minzoom: 14,
        layout: { "symbol-placement": "line", "text-field": ["coalesce", ["get", "nom_desabrege"], ["get", "nom_gauche"], ""], "text-font": regular, "text-size": ["interpolate", ["linear"], ["zoom"], 14, 11.5, 18, 16], "symbol-spacing": 320 },
        paint: { "text-color": c.text, ...halo } },
      { ...base, id: "nom-lieu", type: "symbol", "source-layer": "toponyme_bati_ponc", minzoom: 15.5, filter: ["!=", ["to-string", ["get", "texte"]], ""],
        layout: { "text-field": ["get", "texte"], "text-font": regular, "text-size": 12, "text-max-width": 8, "text-padding": 12 },
        paint: { "text-color": ["match", kind, "zai_vert", c.parkText, c.text], ...halo } },
      // Communes d'abord : le dernier calque prend sa place le premier.
      { ...base, id: "nom-quartier", type: "symbol", "source-layer": "toponyme_localite_ponc", minzoom: 11.5, maxzoom: 16, filter: starts(["BAT_HAMEAU", "BAT_QUARTIER", "TYPO_A_8", "TYPO_A_9", "TYPO_A_10"], kind),
        layout: { "text-field": ["get", "texte"], "text-font": regular, "text-size": 13, "text-max-width": 8, "text-padding": 10 }, paint: { "text-color": c.text, ...halo } },
      { ...base, id: "nom-commune", type: "symbol", "source-layer": "toponyme_localite_ponc", maxzoom: 15, filter: ["any", ["==", ["slice", kind, 0, 11], "BAT_COMMUNE"], ["in", kind, ["literal", ["BAT_CHEF_LIEU_COM", "TYPO_A_1", "TYPO_A_2", "TYPO_A_3", "TYPO_A_4", "TYPO_A_5", "TYPO_A_6", "TYPO_A_7"]]]],
        layout: { "text-field": ["get", "texte"], "text-font": bold, "text-size": ["interpolate", ["linear"], ["zoom"], 8, 12, 13, 17], "text-max-width": 8 }, paint: { "text-color": c.town1, ...halo } },
    ],
  };
}

/** Même carte en images, pour un appareil sans WebGL. */
const pictures = () => L.tileLayer(`${IGN}/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}&FORMAT=image/png`, {
  maxZoom: 19, updateWhenZooming: false, updateWhenIdle: true, keepBuffer: 4, attribution: CREDIT,
});

const drawable = () => {
  const canvas = document.createElement("canvas");
  return !!(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
};

/** Pose le fond de carte, chargé à part : arrêts et bus n'attendent pas. Rend de quoi arrêter. */
export function addBasemap(map: L.Map): () => void {
  if (!drawable()) { pictures().addTo(map); return () => {}; }
  let over = false;
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  let repaint = () => {};
  const paint = () => repaint();
  scheme.addEventListener("change", paint);
  import("@maplibre/maplibre-gl-leaflet").then(({ maplibreGL }) => {
    if (over) return;
    const layer = maplibreGL({ style: mapStyle(scheme.matches), attributionControl: { customAttribution: CREDIT }, fadeDuration: 150 });
    layer.addTo(map);
    repaint = () => { layer.getMaplibreMap().setStyle(mapStyle(scheme.matches)); };
  }).catch(() => { if (!over) pictures().addTo(map); });
  return () => { over = true; scheme.removeEventListener("change", paint); };
}

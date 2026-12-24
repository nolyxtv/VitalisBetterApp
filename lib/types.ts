export type Line = {
  /** Identifiant GTFS (route_id), utilisé par le temps réel. */
  id: string;
  slug: string;
  short: string;
  long: string;
  color: string;
  text: string;
  /** Téléphone de l'exploitant, pour les lignes sur réservation. */
  phone?: string;
};

export type Stop = {
  slug: string;
  name: string;
  lat: number;
  lon: number;
  /** Indices dans Network.lines. */
  lines: number[];
  /** stop_id GTFS regroupés sous ce nom (quais). */
  ids: string[];
};

export type Network = {
  /** Empreinte des données : les fichiers d'arrêt et de ligne ne se lisent qu'avec le réseau de même version. */
  version: string;
  generated: string;
  from: string;
  to: string;
  lines: Line[];
  stops: Stop[];
  /** AAAAMMJJ → services actifs ce jour-là. */
  days: Record<string, number[]>;
};

/** [ligne, destination, service, secondes, trip_id, stop_id, stop_sequence, sur réservation] */
export type Passage = [number, number, number, number, string, string, number, 0 | 1];
export type StopTimes = { headsigns: string[]; times: Passage[] };

export type Direction = { headsign: string; stops: number[]; shape: [number, number][] };
export type LineDetail = { directions: Direction[] };

export type StopUpdate = {
  stop?: string;
  seq?: number;
  delay?: number;
  time?: number;
  /** 1 = arrêt non desservi, 2 = pas de donnée */
  rel?: number;
};
export type TripUpdate = { route?: string; date?: string; canceled?: boolean; delay?: number; stops: StopUpdate[] };
export type Vehicle = {
  id: string;
  trip?: string;
  route?: string;
  lat: number;
  lon: number;
  bearing?: number;
  ts?: number;
};
export type Alert = {
  id: string;
  title: string;
  text: string;
  url?: string;
  routes: string[];
  stops: string[];
  periods: [number, number][];
};
export type Realtime = {
  /** Horodatage du flux (secondes Unix), 0 si aucun flux. */
  ts: number;
  trips: Record<string, TripUpdate>;
  vehicles: Vehicle[];
  alerts: Alert[];
};

/** Courses d'une ligne qui desservent les mêmes quais dans le même ordre. */
export type Pattern = {
  line: number;
  headsign: string;
  /** Indices dans Planner.quays. */
  quays: number[];
  /** stop_sequence de chaque arrêt, pour rapprocher le temps réel. */
  seqs: number[];
  /** Par arrêt : 0 normal, 1 pas de montée, 2 pas de descente, 3 ni l'un ni l'autre ; +4 si montée sur réservation. */
  rules: number[];
  /** Décalages en secondes depuis le départ. */
  profiles: number[][];
  /** [service, départ, profil, trip_id] */
  trips: [number, number, number, string][];
};
export type Planner = { quays: string[]; patterns: Pattern[] };

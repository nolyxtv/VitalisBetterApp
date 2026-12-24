"use client";
import dynamic from "next/dynamic";

// Leaflet a besoin de `window` : jamais rendu côté serveur.
export const MapView = dynamic(() => import("./leaflet-map"), { ssr: false, loading: () => <div className="map" /> });

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Vitaapp, les bus de Poitiers",
    short_name: "Vitaapp",
    description: "Prochains passages des bus de Grand Poitiers, en direct. App non officielle.",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#00525e",
    theme_color: "#00525e",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

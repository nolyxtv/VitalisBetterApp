import type { NextConfig } from "next";

export default {
  // Change à chaque build : le service worker s'en sert pour renouveler son cache.
  env: { NEXT_PUBLIC_BUILD: Date.now().toString(36) },
  headers: async () => [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }],
} satisfies NextConfig;

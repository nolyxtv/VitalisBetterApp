// Interface et derniers horaires consultés hors ligne. Le temps réel n'est jamais mis en cache.
const SHELL = `shell-${new URL(location.href).searchParams.get("v")}`;
const DATA = "data";
const PAGES = ["/", "/favoris", "/arret", "/itineraire", "/lignes", "/ligne", "/carte", "/infos", "/bus"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      const assets = new Set(["/logo.svg", "/icon-192.png"]);
      for (const page of PAGES) {
        const res = await fetch(page, { cache: "reload" });
        if (!res.ok) throw new Error(`${page} : ${res.status}`);
        await cache.put(page, res.clone());
        for (const [url] of (await res.text()).matchAll(/\/_next\/static\/[^"'\\\s)]+/g)) assets.add(url);
      }
      await cache.addAll([...assets]);
      await (await caches.open(DATA)).add("/data/network.json");
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== SHELL && key !== DATA) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

/** Réseau d'abord ; le cache répond si le réseau échoue ou tarde. */
async function fresh(request, cacheName, key, timeout) {
  const cache = await caches.open(cacheName);
  const network = fetch(request).then(async (res) => {
    if (res.ok) await cache.put(key, res.clone());
    return res;
  });
  network.catch(() => {});
  const late = new Promise((resolve) => setTimeout(resolve, timeout));
  const res = await Promise.race([network.catch(() => undefined), late]);
  return res ?? (await cache.match(key)) ?? network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate" && PAGES.includes(url.pathname)) event.respondWith(fresh(request, SHELL, url.pathname, 4000));
  else if (url.pathname.startsWith("/data/")) event.respondWith(fresh(request, DATA, url.pathname, 6000));
  else if (url.pathname.startsWith("/_next/static/") || url.pathname === "/logo.svg")
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then(async (res) => {
            if (res.ok) await (await caches.open(SHELL)).put(request, res.clone());
            return res;
          }),
      ),
    );
});

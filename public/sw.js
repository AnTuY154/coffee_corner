/* Pet Từ Vựng service worker: app-shell cache for offline play.
   Vocabulary data chunks (hashed JS assets) are runtime-cached
   stale-while-revalidate below after their first load, so the
   3,600-word dataset works offline chunk by chunk.
   Game progress is stored in localStorage by the app itself and is
   never sent over the network. */
const CACHE = "wordquest-pet-shell-v3";
const AUDIO_CACHE = "wordquest-pet-audio-v1";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon.svg", "./icons/icon-maskable.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      // Also precache the hashed JS/CSS the shell references, so the very
      // first offline open already has the full game.
      try {
        const res = await fetch("./index.html");
        const html = await res.text();
        const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
        if (assets.length) await cache.addAll(assets);
      } catch {
        // Runtime caching below still covers later visits.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== CACHE && k !== AUDIO_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Human pronunciation recordings (dictionary API media + Wikimedia
  // Commons): cache-first so replaying a word is instant and works
  // offline. Opaque/no-cors responses are cached as-is.
  if (
    url.hostname === "api.dictionaryapi.dev" ||
    url.hostname === "upload.wikimedia.org" ||
    url.hostname === "commons.wikimedia.org"
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(AUDIO_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok || fresh.type === "opaque") {
          void cache.put(request, fresh.clone());
        }
        return fresh;
      })(),
    );
    return;
  }
  // Other cross-origin (fonts, dictionary/Wiktionary JSON lookups):
  // network only, never cached by the shell.
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(CACHE);
          await cache.put("./index.html", fresh.clone());
          return fresh;
        } catch {
          const cached = await caches.match("./index.html");
          return cached ?? Response.error();
        }
      })(),
    );
    return;
  }

  // Same-origin assets: stale-while-revalidate.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((res) => {
          if (res.ok) void cache.put(request, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached ?? network;
    })(),
  );
});

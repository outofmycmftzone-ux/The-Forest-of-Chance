
const CACHE_PREFIX = "forest-of-chance-";
const CACHE_NAME = `${CACHE_PREFIX}v10`;

const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/main.css",
  "./js/app.js",
  "./js/database.js",
  "./js/players.js",
  "./js/session.js",
  "./js/setup.js",
  "./js/prompts.js",
  "./js/eligibility.js",
  "./js/selection.js",
  "./js/cooldowns.js",
  "./js/gameplay.js",
  "./js/interface.js",
  "./data/packs/classic.json",
  "./data/packs/unfiltered.json",
  "./data/packs/intimate.json",
  "./data/packs/wildcard.json"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key =>
              key.startsWith(CACHE_PREFIX) &&
              key !== CACHE_NAME
            )
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;

  if (request.method !== "GET") return;

  const requestUrl = new URL(request.url);
  const scopeUrl = new URL(self.registration.scope);

  const insideScope =
    requestUrl.origin === scopeUrl.origin &&
    requestUrl.pathname.startsWith(scopeUrl.pathname);

  if (!insideScope) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      try {
        const response = await fetch(request);

        if (response.ok) {
          await cache.put(request, response.clone());

          if (request.mode === "navigate") {
            await cache.put("./", response.clone());
          }
        }

        return response;
      } catch (error) {
        const cached = await caches.match(request);

        if (cached) return cached;

        if (request.mode === "navigate") {
          const fallback = await caches.match("./");
          if (fallback) return fallback;
        }

        return Response.error();
      }
    })()
  );
});

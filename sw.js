/* Rabiti service worker: app shell offline, fresh files when online. */
const CACHE = "rabiti-v17-v2";
const ASSETS = [
  "./index.html",
  "./public.html",
  "./app.css",
  "./store.css",
  "./ui.js",
  "./api.js",
  "./views.js",
  "./app.js",
  "./public.js",
  "./linkpage.js",
  "./linkpage.css",
  "./studio.js",
  "./studio.css",
  "./icons.js",
  "./qr.js",
  "./templates.js",
  "./preview.html",
  "./app-update.js",
  "./config.js",
  "./supabase.min.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./assets/rabiti-banner.svg"
];

const scopeUrl = (path) => new URL(path, self.registration.scope).href;

// Some hosts redirect page.html to /page. A redirected response cannot answer a
// navigation, so cache a plain copy of it.
async function plain(response) {
  if (!response.redirected) return response;
  return new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers: response.headers });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(ASSETS.map(async (path) => {
        const request = new Request(path, { cache: "reload" });
        const response = await fetch(request);
        if (!response.ok) throw new Error(`precache failed: ${path}`);
        await cache.put(request, await plain(response));
      })))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => /^rabiti-v/.test(key) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request, fallbackPath) {
  try {
    const response = await fetch(request, { cache: "no-store" });
    if (response && response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
    }
    return response;
  } catch {
    return (await caches.match(request)) ||
      (fallbackPath ? await caches.match(fallbackPath) : null) ||
      Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    const root = new URL("./", self.registration.scope).pathname;
    if (!url.pathname.startsWith(root)) return;
    const rel = url.pathname.slice(root.length).replace(/\/$/, "");
    // Pages by name (with or without .html, which some hosts strip), then short
    // public links (/slug), which the host serves from public.html.
    const page = ["", "index", "index.html"].includes(rel) ? "./index.html"
      : ["public", "public.html"].includes(rel) ? "./public.html"
      : ["preview", "preview.html"].includes(rel) ? "./preview.html"
      : /^[a-z0-9][a-z0-9-]{2,39}$/.test(rel) ? "./public.html"
      : "";
    if (!page) return;
    event.respondWith(networkFirst(request, page));
    return;
  }

  if (!ASSETS.some((path) => scopeUrl(path) === url.href)) return;
  event.respondWith(networkFirst(request));
});

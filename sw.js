// Lock in service worker: precaches the whole app, serves cache-first, updates only when the user taps Reload.
// The block below is generated. Run `npm run precache` after adding or changing any app file.
// BEGIN GENERATED (npm run precache)
const VERSION = "882b7cd165";
const FILES = [
  "./",
  "css/base.css",
  "css/components.css",
  "css/layout.css",
  "css/tokens.css",
  "fonts/bricolage-grotesque-latin-400-normal.woff2",
  "fonts/bricolage-grotesque-latin-600-normal.woff2",
  "fonts/bricolage-grotesque-latin-800-normal.woff2",
  "fonts/jetbrains-mono-latin-500-normal.woff2",
  "fonts/jetbrains-mono-latin-700-normal.woff2",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "index.html",
  "js/app/controller.js",
  "js/core/bus.js",
  "js/core/cats.js",
  "js/core/idb.js",
  "js/core/schema.js",
  "js/core/store.js",
  "js/core/time.js",
  "js/domain/goals.js",
  "js/domain/note.js",
  "js/domain/sessions.js",
  "js/domain/settings.js",
  "js/domain/stats.js",
  "js/domain/tasks.js",
  "js/domain/timer.js",
  "js/main.js",
  "js/services/audio.js",
  "js/services/backup.js",
  "js/services/files.js",
  "js/services/install.js",
  "js/services/notify.js",
  "js/services/obsidian.js",
  "js/services/tabsync.js",
  "js/services/vault-sync.js",
  "js/services/wakelock.js",
  "js/ui/dialog.js",
  "js/ui/dom.js",
  "js/ui/focus-view.js",
  "js/ui/icons.js",
  "js/ui/insights-view.js",
  "js/ui/look.js",
  "js/ui/palette.js",
  "js/ui/settings-view.js",
  "js/ui/tasks-view.js",
  "js/ui/toast.js",
  "manifest.webmanifest"
];
// END GENERATED
const CACHE = `lockin-${VERSION}`;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
});

// A new version waits until the page asks for it, so a running session is never interrupted.
self.addEventListener("message", e => { if (e.data?.type === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("lockin-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(r, { ignoreSearch: true }).then(hit => hit ?? fetch(r).catch(() => (r.mode === "navigate" ? caches.match("./index.html") : Response.error())))
  );
});

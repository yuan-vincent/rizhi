'use strict';
// Limit interception and cleanup to this project under the Pages origin.
const base = self.registration.scope;
const prefix = "rizhi-shell:" + base + ":";
const current = prefix + "2.0.0-preview.1";
const shell = ["./", "./app.js", "./vault.js", "./modules.js", "./planner.js", "./knowledge.js", "./editor.js", "./private.js", "./boot.js",
  "./app.css", "./planner.css", "./knowledge.css", "./modules.css", "./polish.css", "./manifest.webmanifest",
  "../icons/apple-touch-icon.png", "../icons/icon-192.png", "../icons/icon-512.png", "../icons/icon.svg"
].map(path => new URL(path, base).href);
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(current);
    await cache.addAll(shell.map(url => new Request(url, {cache: "reload"})));
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== current) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  url.search = "";
  if (url.href === new URL("index.html", base).href) url.href = base;
  if (!shell.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(current);
    const response = await cache.match(url.href);
    if (response) return response;
    return fetch(req);
  })());
});

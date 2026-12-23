"use strict";

// Network first for the app's own files, so updates arrive right away, with
// the cache as offline fallback. The pinned Supabase library from the CDN is
// cache first because its URL never changes. Supabase API and Storage
// requests are never cached.

const CACHE_NAME = "thrifi-shell-v8";
const SUPABASE_LIBRARY = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
const APP_SHELL = [
  "./",
  "./index.html",
  "./wardrobe.css",
  "./manifest.webmanifest",
  "./wardrobe-icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/logo-mark.svg",
  "./fonts/vt323.woff2",
  "./fonts/press-start-2p.woff2",
  "./js/main.js",
  "./js/auth.js",
  "./js/config.js",
  "./js/supabase.js",
  "./js/state.js",
  "./js/store.js",
  "./js/sync-core.js",
  "./js/photos.js",
  "./js/constants.js",
  "./js/domain.js",
  "./js/dates.js",
  "./js/html.js",
  "./js/toast.js",
  "./js/actions.js",
  "./js/render.js",
  "./js/views/catalog.js",
  "./js/views/detail.js",
  "./js/views/love.js",
  "./js/views/settings.js",
  "./js/views/import.js",
  "./js/views/worn.js",
  "./js/views/tester.js",
  SUPABASE_LIBRARY
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;

  if (request.url === SUPABASE_LIBRARY) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
    return;
  }

  if (new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match(request).then(cached => {
      if (cached) return cached;
      if (request.mode === "navigate") return caches.match("./index.html");
      return Response.error();
    }))
  );
});

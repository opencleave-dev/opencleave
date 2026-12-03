// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// opencleave offline cache. Pages: network first. Built files: cache first (their names change when they change).
// Forecasts and orbit data: network first, last copy when offline.
const CACHE = 'opencleave-v3';
const CORE = ['/', '/favicon.svg', '/manifest.webmanifest', '/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function networkFirst(req, fallbackKey) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(fallbackKey || req, res.clone());
    return res;
  } catch {
    return (await cache.match(fallbackKey || req)) || Response.error();
  }
}
async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') { e.respondWith(networkFirst(req, '/')); return; }
  if (url.origin === location.origin && url.pathname.startsWith('/data/')) { e.respondWith(networkFirst(req)); return; }
  if (url.origin === location.origin) { e.respondWith(cacheFirst(req)); return; }
  if (/open-meteo\.com$/.test(url.hostname)) { e.respondWith(networkFirst(req)); }
});

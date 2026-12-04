/*
 * PEDINEO NICU prototype: offline worker.
 * Network first, so people always get the latest build when online; the cached copy
 * is used only when the network fails. Fonts are cached separately. No patient data is
 * involved: the demo data lives in the browser's local storage, not in this cache.
 * VERSION and PRECACHE are replaced by scripts/build.mjs.
 */
'use strict';

var VERSION = '0.7.0-238981be';
var PRECACHE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/icon.svg', 'icons/apple-touch-icon.png'];
var PREFIX = 'pedineo-nicu-';
var CACHE = PREFIX + VERSION;
var FONT_CACHE = PREFIX + 'fonts';

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        return Promise.all(PRECACHE.map(function (url) {
          return cache.add(new Request(url, { cache: 'reload' })).catch(function () { return null; });
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) {
          return k.indexOf(PREFIX) === 0 && k !== CACHE && k !== FONT_CACHE;
        }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function fromCache(request) {
  return caches.match(request).then(function (hit) {
    if (hit) return hit;
    if (request.mode === 'navigate') {
      return caches.match('index.html').then(function (page) { return page || caches.match('./'); });
    }
    return undefined;
  }).then(function (response) { return response || Response.error(); });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request).then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      }).catch(function () { return fromCache(request); })
    );
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(function (cache) {
        return cache.match(request).then(function (hit) {
          var network = fetch(request).then(function (response) {
            if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone());
            return response;
          }).catch(function () { return hit || Response.error(); });
          return hit || network;
        });
      })
    );
  }
});

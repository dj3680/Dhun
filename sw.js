// Dhun service worker — caches the app shell so Dhun opens instantly and
// can be installed. Music streams and API calls always go to the network.
var CACHE = 'dhun-v21';
var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/style.css?v=13',
  './assets/js/config.js?v=3',
  './assets/js/api.js?v=4',
  './assets/js/app.js?v=17',
  './assets/img/icon.svg',
  './assets/img/icon.svg'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url;
  try { url = new URL(e.request.url); } catch (err) { return; }
  // Music streams and API calls are NEVER stored on the device — only the
  // app's own shell files are cached. Played songs live in the player's
  // temporary memory buffer and are discarded.
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: false }).then(function (hit) {
      return hit || fetch(e.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        return res;
      });
    })
  );
});

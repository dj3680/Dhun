// Dhun service worker — caches the app shell so Dhun opens instantly and
// can be installed. Music streams and API calls always go to the network.
var CACHE = 'dhun-v16';
var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/style.css?v=10',
  './assets/js/config.js?v=2',
  './assets/js/api.js?v=4',
  './assets/js/app.js?v=12',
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
  var url = e.request.url;
  if (e.request.method !== 'GET' || url.indexOf('pipedapi') >= 0 || url.indexOf('googlevideo') >= 0 || url.indexOf('ytimg') >= 0 || url.indexOf('script.google') >= 0) return;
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

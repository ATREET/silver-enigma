const CACHE = 'scoreboard-v11';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './logic.js',
  './version.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('scoreboard-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function isShell(url, request) {
  if (request.mode === 'navigate') return true;
  return /\/(?:index\.html|app\.js|style\.css|logic\.js|version\.js)$/.test(url.pathname);
}

function store(request, response) {
  if (!response || !response.ok || response.redirected) return;
  var copy = response.clone();
  caches.open(CACHE).then(function (c) { return c.put(request, copy); }).catch(function () {});
}

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.indexOf('/scoreboard') === -1) return;
  if (!isShell(url, e.request)) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(e.request).then(function (res) {
        store(e.request, res);
        return res;
      }).catch(function () { return hit || caches.match('./index.html'); });
      if (hit) return hit;
      return net;
    }));
    return;
  }
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
    store(e.request, res);
    return res;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      return hit || caches.match('./index.html');
    });
  }));
});

const CACHE = 'flights-v13';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './logic.js',
  './airports.js',
  './version.js',
  './manifest.webmanifest',
  './icons/icon-180.png?v=3',
  './icons/icon-192.png?v=3',
  './icons/icon-512.png?v=3'
];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(SHELL);
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) {
      return key !== CACHE && key.indexOf('flights-') === 0;
    }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});

function isData(url) {
  return /\/data\/(schedule|sample)\.json$/.test(url.pathname);
}

function isShell(url, request) {
  if (request.mode === 'navigate') return true;
  return /\/(?:index\.html|app\.js|style\.css|logic\.js|airports\.js|version\.js)$/.test(url.pathname);
}

function store(request, response) {
  if (!response || !response.ok || response.redirected) return;
  var copy = response.clone();
  caches.open(CACHE).then(function (cache) { return cache.put(request, copy); }).catch(function () {});
}

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.indexOf('/flights') === -1 && url.pathname.indexOf('/data/') === -1) return;

  if (isData(url)) {
    event.respondWith(fetch(event.request).then(function (res) {
      if (res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { return cache.put(event.request, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(event.request).then(function (cached) {
        if (!cached) return cached;
        return cached.blob().then(function (blob) {
          var headers = new Headers(cached.headers);
          headers.set('X-Flights-Offline', '1');
          return new Response(blob, { status: cached.status, statusText: cached.statusText, headers: headers });
        });
      });
    }));
    return;
  }

  if (isShell(url, event.request)) {
    event.respondWith(fetch(event.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
      store(event.request, res);
      return res;
    }).catch(function () {
      return caches.match(event.request).then(function (hit) { return hit || caches.match('./index.html'); });
    }));
    return;
  }

  event.respondWith(caches.match(event.request).then(function (hit) {
    var net = fetch(event.request).then(function (res) {
      store(event.request, res);
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});

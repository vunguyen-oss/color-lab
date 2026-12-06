/* Color Lab — Offline PWA Service Worker */
const CACHE_NAME = 'colorlab-v5';

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/lab.css',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './data/lessons.js',
  './js/app.js',
  './js/chromaticity.js',
  './js/cie-data.js',
  './js/color.js',
  './js/compression.js',
  './js/deep.js',
  './js/pipeline3d.js',
  './js/plot.js',
  './js/scenes.js',
  './js/sensor.js',
  './js/spectral.js',
  './js/vendor/three.bundle.js',
  './js/widgets/compress.js',
  './js/widgets/grade.js',
  './js/widgets/light.js',
  './js/widgets/lut.js',
  './js/widgets/ocio.js',
  './js/widgets/odt.js',
  './js/widgets/pipeline.js',
  './js/widgets/recap.js',
  './js/widgets/selftest.js',
  './js/widgets/sensor.js',
  './js/widgets/spaces.js',
  './js/widgets/tonemap.js',
  './js/widgets/transfer.js',
  './js/widgets/twoaxes.js',
  './js/widgets/vision.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) {
          return caches.delete(k);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return res;
      }).catch(function () {
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      });
    })
  );
});

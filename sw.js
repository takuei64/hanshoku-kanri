'use strict';

const CACHE_NAME = 'breeding-pwa-v169-attention-pregwait';
const BASE_PATH = '/hanshoku-kanri/';
const APP_SHELL = [
  BASE_PATH,
  BASE_PATH + 'index.html',
  BASE_PATH + 'manifest.webmanifest',
  BASE_PATH + 'icon-192.png',
  BASE_PATH + 'icon-512.png',
  BASE_PATH + 'breeding.css',
  BASE_PATH + 'pwa.css',
  BASE_PATH + 'pwa-runtime.js',
  BASE_PATH + 'pwa-hooks.js',
  BASE_PATH + 'js_offline.js',
  BASE_PATH + 'js_app.js',
  BASE_PATH + 'js_semenmaker.js',
  BASE_PATH + 'js_breeding.js',
  BASE_PATH + 'js_postmating.js',
  BASE_PATH + 'js_reheatcheck.js',
  BASE_PATH + 'js_pregcheck.js',
  BASE_PATH + 'js_farrowing.js',
  BASE_PATH + 'js_nursing.js',
  BASE_PATH + 'js_sow.js',
  BASE_PATH + 'js_pentask.js'
];

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) {
        return Promise.all(APP_SHELL.map(function(url) {
          return fetch(new Request(url, { cache: 'no-cache' })).then(function(res) {
            if (res && res.ok) return cache.put(url, res);
          });
        }));
      })
      .then(function() { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys()
      .then(function(keys) {
        return Promise.all(keys.filter(function(key) {
          return key.indexOf('breeding-pwa-') === 0 && key !== CACHE_NAME;
        }).map(function(key) {
          return caches.delete(key);
        }));
      })
      .then(function() { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(event) {
  var request = event.request;
  var url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // ブラウザのHTTPキャッシュ（GitHub Pagesは10分）で古いHTML/JSが出ないよう、
  // navigate を含めて毎回サーバーに確認する（navigate Request の直接複製は不可なので URL から生成）。
  var networkRequest = new Request(request.url, { cache: 'no-cache' });
  event.respondWith(
    fetch(networkRequest).then(function(response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function(cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function() {
      return caches.match(request, { ignoreSearch: true }).then(function(cached) {
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          return new Response('オフライン準備が未完了です', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        }
        return new Response('', { status: 504 });
      });
    })
  );
});

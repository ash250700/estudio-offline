// sw.js — service worker: guarda en caché la app entera (HTML, CSS, JS y
// las librerías de CDN) para que, tras la primera visita con conexión,
// vuelva a abrir y funcionar sin internet.

const CACHE_NAME = 'estudio-offline-v4';

// Lo esencial de la propia app: se cachea sí o sí en la instalación
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/db.js',
  './js/pdf-extract.js',
  './js/ocr.js',
  './js/embeddings.js',
  './js/search.js',
  './js/llm.js',
  './js/app.js',
  './manifest.json',
  './assets/logo-full.svg',
  './assets/logo-round.svg',
  './favicon.png',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
      )
    )
  );
  self.clients.claim();
});

// Estrategia: caché primero, y si no está, red — y lo que llegue por red
// (incluidas las librerías de CDN: pdf.js, tesseract.js, los modelos...)
// se va guardando también para la próxima vez que no haya conexión.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      return fetch(event.request)
        .then((response) => {
          if (!response || response.status !== 200) return response;

          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone).catch(() => {
              // algunas respuestas (opacas, muy grandes) pueden no poder
              // cachearse; no pasa nada, simplemente no se guardan
            });
          });
          return response;
        })
        .catch(() => cached);
    })
  );
});

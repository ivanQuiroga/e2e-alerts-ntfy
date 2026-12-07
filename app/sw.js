// Copyright (c) 2026 LindeCode S.A.S. y sus autores.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// sw.js — solo permite instalar la PWA y abrirla sin red. Guarda en caché los archivos propios;
// los avisos (ntfy.sh) nunca se guardan en caché: siempre se piden en vivo.
const VERSION = "e2e-alerts-v3";
const ARCHIVOS = ["./", "index.html", "app.js", "cifrado.js", "almacen.js", "estilo.css", "manifest.webmanifest", "icono.svg",
  "fuentes/manrope-400.woff2", "fuentes/manrope-600.woff2", "fuentes/manrope-700.woff2",
  "fuentes/dm-mono-400.woff2", "fuentes/dm-mono-500.woff2"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // ntfy.sh: directo a la red
  // Red primero (para recibir correcciones), caché si no hay conexión
  e.respondWith(fetch(e.request).then((r) => {
    const copia = r.clone();
    caches.open(VERSION).then((c) => c.put(e.request, copia));
    return r;
  }).catch(() => caches.match(e.request)));
});

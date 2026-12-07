// Copyright (c) 2026 LindeCode S.A.S. y sus autores.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// sw.js — instalar la PWA, abrirla sin red y mostrar las notificaciones push (Web Push de ntfy.sh). Guarda en caché los archivos propios;
// los avisos (ntfy.sh) nunca se guardan en caché: siempre se piden en vivo.
const VERSION = "e2e-alerts-v5";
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

// --- Notificaciones push --------------------------------------------------------------------------------
// ntfy.sh entrega el mensaje tal cual: el detalle va cifrado. La notificación solo dice que hay un aviso y su
// nivel (se ve en la pantalla bloqueada); el detalle se descifra dentro de la app al abrirla.
const NIVELES = { 5: "URGENTE", 4: "importante" };
self.addEventListener("push", (e) => {
  let datos = {};
  try { datos = e.data?.json() ?? {}; } catch { /* carga no JSON: aviso genérico */ }
  const m = datos.message || {};
  if (datos.event && datos.event !== "message") return; // avisos internos de ntfy (p. ej. expiración)
  const nivel = NIVELES[m.priority];
  e.waitUntil(self.registration.showNotification(nivel ? `Aviso de seguridad ${nivel}` : "Aviso de seguridad", {
    body: "Toca para ver el detalle.",
    icon: "icono.svg",
    tag: m.id || "aviso",
    requireInteraction: m.priority >= 4,
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
    const abierta = ventanas.find((v) => new URL(v.url).pathname.startsWith(new URL(self.registration.scope).pathname));
    return abierta ? abierta.focus() : self.clients.openWindow("./");
  }));
});

// sw.js — solo permite instalar la PWA y abrirla sin red. Guarda en caché los archivos propios;
// los avisos (ntfy.sh) nunca se guardan en caché: siempre se piden en vivo.
const VERSION = "alertas-v1";
const ARCHIVOS = ["./", "index.html", "app.js", "cifrado.js", "almacen.js", "estilo.css", "manifest.webmanifest", "icono.svg"];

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

// Copyright (c) 2026 LindeCode S.A.S. y sus autores.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// app.js — configura el canal y la llave, descarga los avisos recientes de ntfy y los muestra descifrados.
// Los mensajes visibles evitan detalles técnicos; el detalle va a la consola del navegador.
import { importarLlave, descifrar, esTextoLlave, SinLlave } from "./cifrado.js";
import { leer, guardar, borrarTodo } from "./almacen.js";

// GitHub Pages no permite la cabecera frame-ancestors: no funcionar dentro de un marco (clickjacking)
if (window.top !== window.self) {
  document.documentElement.replaceChildren();
  throw new Error("Esta aplicación no puede abrirse dentro de otra página.");
}

const NTFY = "https://ntfy.sh";
const MAX_LLAVES = 5; // la actual y las anteriores, para seguir leyendo avisos de antes de una rotación

// Lista de llaves (la más reciente primero). Migra el formato anterior de una sola llave.
async function leerLlaves() {
  const llaves = await leer("llaves");
  if (llaves) return llaves;
  const una = await leer("llave");
  return una ? [una] : [];
}
const VENTANA = "12h"; // ntfy.sh conserva los mensajes unas 12 h
const $ = (id) => document.getElementById(id);
const NIVELES = { urgent: "Urgente", high: "Importante", default: "Aviso" };
const TIPOS = {
  "acceso-ssh": "Acceso al servidor", sudo: "Uso de permisos de administración", rce: "Posible intrusión",
  egreso: "Conexión saliente nueva", critica: "Cambio crítico", revision: "Revisión",
};

function mostrar(vista) {
  for (const v of ["vista-config", "vista-avisos"]) $(v).hidden = v !== vista;
}

function estado(texto, error = false) {
  $("estado").textContent = texto;
  $("estado").className = error ? "estado error" : "estado";
}

function errorConfig(texto) {
  $("error-config").textContent = texto;
  $("error-config").className = texto ? "estado error" : "estado";
}

// --- Configuración -----------------------------------------------------------------------------------
async function configurar(evento) {
  evento.preventDefault();
  errorConfig("");
  const tema = $("tema").value.trim();
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(tema)) {
    errorConfig("El canal no es válido. Cópialo de nuevo, sin espacios ni direcciones web.");
    return;
  }
  let llave;
  try {
    llave = await importarLlave($("llave").value);
  } catch (e) {
    console.warn("llave:", e);
    errorConfig("La llave no es válida. Cópiala de nuevo o léela con el código QR.");
    return;
  }
  await guardar("tema", tema);
  // Se agrega sin borrar las anteriores. CryptoKey no extraíbles: IndexedDB las guarda sin exponer sus bytes
  const llaves = [llave, ...(await leerLlaves()).filter((k) => k.id !== llave.id)].slice(0, MAX_LLAVES);
  await guardar("llaves", llaves);
  $("llave").value = "";
  await iniciar().catch((e) => { console.error(e); mostrar("vista-config"); errorConfig("Algo falló al abrir la aplicación. Recarga la página."); });
}

// Un mismo botón lee los dos QR: si el texto es una llave va al campo de la llave; si no, al del canal
async function escanearQR() {
  if (!("BarcodeDetector" in window)) {
    errorConfig("Este navegador no puede leer códigos QR. Pega el canal y la llave.");
    return;
  }
  const video = $("camara");
  const flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
  video.srcObject = flujo; video.hidden = false; await video.play();
  const detector = new BarcodeDetector({ formats: ["qr_code"] });
  const buscar = async () => {
    const codigos = await detector.detect(video).catch(() => []);
    if (codigos.length) {
      const texto = codigos[0].rawValue.trim();
      $(esTextoLlave(texto) ? "llave" : "tema").value = texto;
      flujo.getTracks().forEach((t) => t.stop()); video.hidden = true;
      errorConfig("");
    } else requestAnimationFrame(buscar);
  };
  buscar();
}

// --- Avisos ------------------------------------------------------------------------------------------
async function descargar(tema) {
  const respuesta = await fetch(`${NTFY}/${encodeURIComponent(tema)}/json?poll=1&since=${VENTANA}`, {
    cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
  });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  return (await respuesta.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l))
    .filter((m) => m.event === "message");
}

function tarjeta(aviso, motivo) {
  const plantilla = $("plantilla-aviso").content.cloneNode(true);
  const art = plantilla.querySelector("article");
  if (!aviso) {
    art.classList.add("p-error");
    if (motivo instanceof SinLlave) {
      plantilla.querySelector(".nivel").textContent = "Sin llave";
      plantilla.querySelector(".titulo").textContent = "Aviso enviado con una llave que no está en este dispositivo";
      plantilla.querySelector(".cuerpo").textContent =
        "Si cambiaste de llave hace poco, agrega la anterior con «Agregar llave» para leerlo.";
    } else {
      plantilla.querySelector(".nivel").textContent = "No verificado";
      plantilla.querySelector(".titulo").textContent = "Aviso que no se pudo leer";
      plantilla.querySelector(".cuerpo").textContent =
        "Este aviso fue modificado en el camino. Si se repite, avisa a quien administra el servidor.";
    }
    return plantilla;
  }
  const prioridad = NIVELES[aviso.prioridad] ? aviso.prioridad : "default";
  art.classList.add(`p-${prioridad}`);
  // Todo como textContent: el aviso puede contener texto del atacante y nunca se interpreta como HTML
  plantilla.querySelector(".nivel").textContent = NIVELES[prioridad];
  plantilla.querySelector(".titulo").textContent = aviso.titulo || "Aviso";
  plantilla.querySelector(".meta").textContent =
    `${new Date(aviso.ts * 1000).toLocaleString()} · ${TIPOS[aviso.tipo] || "Aviso"} · ${aviso.host || ""}`;
  plantilla.querySelector(".cuerpo").textContent = aviso.cuerpo || "";
  return plantilla;
}

async function actualizar() {
  const tema = await leer("tema");
  const llaves = await leerLlaves();
  estado("Buscando avisos…");
  let mensajes;
  try {
    mensajes = await descargar(tema);
  } catch (e) {
    console.warn("descarga:", e);
    estado("No se pudo conectar con el servicio de avisos. Revisa tu conexión e intenta de nuevo.", true);
    return;
  }
  const lista = $("lista");
  lista.replaceChildren();
  let n = 0;
  for (const m of mensajes.reverse()) {
    try {
      const aviso = await descifrar(m.message, llaves);
      if (aviso) { lista.append(tarjeta(aviso)); n++; }
    } catch (e) {
      console.warn("aviso no verificado:", e);
      lista.append(tarjeta(null, e));
    }
  }
  const nLlaves = llaves.length > 1 ? ` · ${llaves.length} llaves guardadas` : "";
  estado((n ? `${n} ${n === 1 ? "aviso" : "avisos"} de las últimas 12 horas.` : "No hay avisos en las últimas 12 horas.") + nLlaves);
}

// --- Notificaciones push (Web Push de ntfy.sh) -------------------------------------------------------
// El navegador recibe el aviso aunque la app esté cerrada. ntfy.sh olvida la suscripción si no se renueva,
// así que se renueva cada vez que se abre la app. En iPhone solo funciona con la app instalada en inicio.
const pushDisponible = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function b64urlABytes(t) {
  const b = atob(t.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function suscribirPush() {
  const tema = await leer("tema");
  const registro = await navigator.serviceWorker.ready;
  let sub = await registro.pushManager.getSubscription();
  if (!sub) {
    const config = await (await fetch(`${NTFY}/v1/config`, { credentials: "omit" })).json();
    if (!config.enable_web_push) throw new Error("ntfy sin Web Push");
    sub = await registro.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: b64urlABytes(config.web_push_public_key),
    });
  }
  const { endpoint, keys } = sub.toJSON();
  const r = await fetch(`${NTFY}/v1/webpush`, {
    method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint, auth: keys.auth, p256dh: keys.p256dh, topics: [tema] }),
  });
  if (!r.ok) throw new Error(`webpush HTTP ${r.status}`);
}

async function desuscribirPush() {
  if (!pushDisponible()) return;
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (!sub) return;
  await fetch(`${NTFY}/v1/webpush`, {
    method: "DELETE", credentials: "omit", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

function pintarBotonPush() {
  const boton = $("notificaciones");
  boton.hidden = !pushDisponible() || Notification.permission === "granted";
  if (pushDisponible() && Notification.permission === "denied") {
    boton.hidden = false; boton.disabled = true;
    boton.textContent = "Notificaciones bloqueadas en el navegador";
  }
}

async function activarNotificaciones() {
  if (await Notification.requestPermission() !== "granted") { pintarBotonPush(); return; }
  try {
    await suscribirPush();
    estado("Notificaciones activadas en este dispositivo.");
  } catch (e) {
    console.warn("push:", e);
    estado("No se pudieron activar las notificaciones. Intenta de nuevo más tarde.", true);
  }
  pintarBotonPush();
}

async function renovarPush() {
  if (pushDisponible() && Notification.permission === "granted") await suscribirPush().catch((e) => console.warn("push:", e));
}

async function olvidar() {
  if (!confirm("¿Borrar el canal y todas las llaves de este dispositivo? Tendrás que configurarlo de nuevo.")) return;
  await desuscribirPush();
  await borrarTodo();
  $("lista").replaceChildren();
  mostrar("vista-config");
}

async function iniciar() {
  let llave;
  try {
    // Si el almacenamiento local no responde (navegador privado, bloqueado), no dejar la pantalla vacía
    llave = await Promise.race([leerLlaves().then((l) => l[0]),
      new Promise((_, rechazar) => setTimeout(() => rechazar(new Error("IndexedDB sin respuesta")), 4000))]);
  } catch (e) {
    console.error("almacén:", e);
    mostrar("vista-config");
    errorConfig("Este navegador no permite guardar datos en el dispositivo. Prueba fuera del modo privado o con otro navegador.");
    return;
  }
  $("volver").hidden = !llave;
  if (llave) { mostrar("vista-avisos"); pintarBotonPush(); renovarPush(); await actualizar(); }
  else mostrar("vista-config");
}

$("form-config").addEventListener("submit", configurar);
$("escanear").addEventListener("click", () => escanearQR().catch((e) => {
  console.warn("cámara:", e);
  errorConfig("No se pudo usar la cámara. Revisa el permiso o pega el canal y la llave.");
}));
$("actualizar").addEventListener("click", actualizar);
$("olvidar").addEventListener("click", olvidar);
// Agregar llave: misma pantalla de configuración, con el canal ya escrito; las llaves anteriores se conservan
$("agregar-llave").addEventListener("click", async () => {
  $("tema").value = (await leer("tema")) || "";
  errorConfig("");
  mostrar("vista-config");
  $("llave").focus();
});
$("volver").addEventListener("click", () => { mostrar("vista-avisos"); });
$("notificaciones").addEventListener("click", activarNotificaciones);
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("vista-avisos").hidden) actualizar(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
iniciar().catch((e) => { console.error(e); mostrar("vista-config"); errorConfig("Algo falló al abrir la aplicación. Recarga la página."); });

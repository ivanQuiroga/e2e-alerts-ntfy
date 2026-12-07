// app.js — configura el tema y la llave, descarga los avisos recientes de ntfy y los muestra descifrados.
import { importarLlave, descifrar } from "./cifrado.js";
import { leer, guardar, borrarTodo } from "./almacen.js";

const NTFY = "https://ntfy.sh";
const VENTANA = "12h"; // ntfy.sh conserva los mensajes unas 12 h
const $ = (id) => document.getElementById(id);

function mostrar(vista) {
  for (const v of ["vista-config", "vista-avisos"]) $(v).hidden = v !== vista;
}

function estado(texto, error = false) {
  $("estado").textContent = texto;
  $("estado").className = error ? "estado error" : "estado";
}

// --- Configuración -----------------------------------------------------------------------------------
async function configurar(evento) {
  evento.preventDefault();
  const tema = $("tema").value.trim();
  try {
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(tema)) throw new Error("Tema inválido (20-64 caracteres, sin URL).");
    const llave = await importarLlave($("llave").value);
    await guardar("tema", tema);
    await guardar("llave", llave); // CryptoKey no extraíbles: IndexedDB las guarda sin exponer sus bytes
    $("llave").value = "";
    await iniciar();
  } catch (e) {
    $("error-config").textContent = e.message;
  }
}

async function escanearQR() {
  if (!("BarcodeDetector" in window)) {
    $("error-config").textContent = "Este navegador no lee QR: pega el texto de la llave.";
    return;
  }
  const video = $("camara");
  const flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
  video.srcObject = flujo; video.hidden = false; await video.play();
  const detector = new BarcodeDetector({ formats: ["qr_code"] });
  const buscar = async () => {
    const codigos = await detector.detect(video).catch(() => []);
    if (codigos.length) {
      $("llave").value = codigos[0].rawValue;
      flujo.getTracks().forEach((t) => t.stop()); video.hidden = true;
    } else requestAnimationFrame(buscar);
  };
  buscar();
}

// --- Avisos ------------------------------------------------------------------------------------------
async function descargar(tema) {
  const respuesta = await fetch(`${NTFY}/${encodeURIComponent(tema)}/json?poll=1&since=${VENTANA}`, {
    cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
  });
  if (!respuesta.ok) throw new Error(`ntfy respondió ${respuesta.status}`);
  return (await respuesta.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l))
    .filter((m) => m.event === "message");
}

function tarjeta(aviso, error) {
  const plantilla = $("plantilla-aviso").content.cloneNode(true);
  const art = plantilla.querySelector("article");
  if (error) {
    art.classList.add("p-error");
    plantilla.querySelector(".titulo").textContent = "Mensaje no válido";
    plantilla.querySelector(".cuerpo").textContent = error;
    return plantilla;
  }
  art.classList.add(`p-${aviso.prioridad || "default"}`);
  // Todo como textContent: el aviso puede contener texto del atacante y nunca se interpreta como HTML
  plantilla.querySelector(".titulo").textContent = aviso.titulo || "Aviso";
  plantilla.querySelector(".meta").textContent =
    `${new Date(aviso.ts * 1000).toLocaleString()} · ${aviso.host || "?"} · ${aviso.tipo || "?"}`;
  plantilla.querySelector(".cuerpo").textContent = aviso.cuerpo || "";
  return plantilla;
}

async function actualizar() {
  const tema = await leer("tema");
  const llave = await leer("llave");
  estado("Descargando…");
  try {
    const mensajes = await descargar(tema);
    const lista = $("lista");
    lista.replaceChildren();
    let n = 0;
    for (const m of mensajes.reverse()) {
      try {
        const aviso = await descifrar(m.message, llave);
        if (aviso) { lista.append(tarjeta(aviso)); n++; }
      } catch (e) {
        lista.append(tarjeta(null, e.message));
      }
    }
    estado(n ? `${n} avisos de las últimas ${VENTANA}` : `Sin avisos cifrados en las últimas ${VENTANA}`);
  } catch (e) {
    estado(`No se pudo descargar: ${e.message}`, true);
  }
}

async function olvidar() {
  if (!confirm("¿Borrar el tema y la llave de este dispositivo?")) return;
  await borrarTodo();
  mostrar("vista-config");
}

async function iniciar() {
  if (await leer("llave")) { mostrar("vista-avisos"); await actualizar(); }
  else mostrar("vista-config");
}

$("form-config").addEventListener("submit", configurar);
$("escanear").addEventListener("click", () => escanearQR().catch((e) => ($("error-config").textContent = e.message)));
$("actualizar").addEventListener("click", actualizar);
$("olvidar").addEventListener("click", olvidar);
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("vista-avisos").hidden) actualizar(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
iniciar();

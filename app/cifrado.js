// Copyright (c) 2026 LindeCode S.A.S. y sus autores.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// cifrado.js — formato lcs1 (docs/formato.md). Solo WebCrypto: sin dependencias.
// Cifrar y luego autenticar: AES-256-CBC + HMAC-SHA256. La etiqueta se verifica ANTES de descifrar.

const PREFIJO_LLAVE = "lcs1-llave:";

// ¿El texto leído (QR o pegado) es una llave? Si no, se trata como canal.
export const esTextoLlave = (texto) => texto.trim().startsWith(PREFIJO_LLAVE);
const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64urlADatos(texto) {
  const b64 = texto.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(texto.length / 4) * 4, "=");
  const bin = atob(b64);
  const datos = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) datos[i] = bin.charCodeAt(i);
  return datos;
}

function concatenar(...partes) {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const salida = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { salida.set(p, pos); pos += p.length; }
  return salida;
}

// "lcs1-llave:<id>:<base64url 64 bytes>" → { id, cifrado, autenticacion } (CryptoKey no extraíbles)
export async function importarLlave(texto) {
  texto = texto.trim();
  if (!texto.startsWith(PREFIJO_LLAVE)) throw new Error("No es una llave lcs1.");
  const [id, b64] = texto.slice(PREFIJO_LLAVE.length).split(":");
  if (!/^[0-9a-f]{8}$/.test(id || "")) throw new Error("Identificador de llave inválido.");
  const bytes = b64urlADatos(b64 || "");
  if (bytes.length !== 64) throw new Error("La llave debe tener 64 bytes.");
  const cifrado = await crypto.subtle.importKey("raw", bytes.slice(0, 32), { name: "AES-CBC" }, false, ["decrypt"]);
  const autenticacion = await crypto.subtle.importKey(
    "raw", bytes.slice(32), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  bytes.fill(0); // no dejar los bytes de la llave en memoria más de lo necesario
  return { id, cifrado, autenticacion };
}

// "lcs1.<id>.<base64url(iv||cifrado||etiqueta)>" → objeto JSON del aviso, o null si no es lcs1.
// Acepta una llave o una lista (llaves anteriores tras una rotación): usa la del identificador del mensaje.
// Lanza error si no hay llave con ese identificador o si la etiqueta no coincide (mensaje alterado).
export class SinLlave extends Error {}
export async function descifrar(mensaje, llaves) {
  const partes = (mensaje || "").trim().split(".");
  if (partes.length !== 3 || partes[0] !== "lcs1") return null;
  const [, id, b64] = partes;
  const llave = (Array.isArray(llaves) ? llaves : [llaves]).find((k) => k.id === id);
  if (!llave) throw new SinLlave(`Mensaje cifrado con otra llave (${id}).`);
  const datos = b64urlADatos(b64);
  if (datos.length < 16 + 16 + 32) throw new Error("Mensaje demasiado corto.");
  const iv = datos.slice(0, 16);
  const cifradoBytes = datos.slice(16, datos.length - 32);
  const etiqueta = datos.slice(datos.length - 32);

  const autenticado = concatenar(enc.encode(`lcs1.${id}.`), iv, cifradoBytes);
  const valido = await crypto.subtle.verify("HMAC", llave.autenticacion, etiqueta, autenticado);
  if (!valido) throw new Error("Etiqueta inválida: mensaje alterado o llave equivocada.");

  const claro = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, llave.cifrado, cifradoBytes);
  const aviso = JSON.parse(dec.decode(claro));
  if (aviso.v !== 1) throw new Error(`Versión de aviso no soportada: ${aviso.v}`);
  return aviso;
}

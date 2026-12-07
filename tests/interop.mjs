// Copyright (c) 2026 LindeCode S.A.S. y sus autores.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// interop.mjs — el emisor bash (openssl) y el cliente (WebCrypto) deben entenderse.
// Uso: node tests/interop.mjs   (requiere bash, openssl, xxd y basenc en el PATH)
import { execFileSync } from "node:child_process";
import { importarLlave, descifrar, esTextoLlave, SinLlave } from "../app/cifrado.js";

const emisor = new URL("../herramientas/emisor-lcs1.sh", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const bash = (args, entrada) => execFileSync("bash", [emisor, ...args], { input: entrada, encoding: "utf8" }).trim();
let fallos = 0;
const prueba = async (nombre, fn) => {
  try { await fn(); console.log(`ok    ${nombre}`); } catch (e) { fallos++; console.log(`FALLA ${nombre}: ${e.message}`); }
};

const textoLlave = bash(["nueva-llave"]);
const llave = await importarLlave(textoLlave);
const aviso = { v: 1, ts: 1765090091, host: "srv", tipo: "acceso-ssh", prioridad: "urgent",
  titulo: "acceso SSH de operador", cuerpo: "Cuenta: operador\nIP: 1.2.3.4\n<script>alert(1)</script> ñ —" };
const mensaje = bash(["cifrar", textoLlave], JSON.stringify(aviso));

await prueba("descifra lo que cifra openssl", async () => {
  const r = await descifrar(mensaje, llave);
  if (JSON.stringify(r) !== JSON.stringify(aviso)) throw new Error("contenido distinto");
});
await prueba("rechaza mensaje alterado", async () => {
  const [p, id, b] = mensaje.split(".");
  const alterado = `${p}.${id}.${b.slice(0, 30)}${b[30] === "A" ? "B" : "A"}${b.slice(31)}`;
  await descifrar(alterado, llave).then(() => { throw new Error("aceptó un mensaje alterado"); },
    (e) => { if (!/Etiqueta/.test(e.message)) throw e; });
});
await prueba("rechaza otra llave", async () => {
  const otra = await importarLlave(bash(["nueva-llave"]));
  await descifrar(mensaje, otra).then(() => { throw new Error("aceptó otra llave"); }, () => {});
});
await prueba("ignora mensajes no lcs1", async () => {
  if ((await descifrar("Aviso de seguridad", llave)) !== null) throw new Error("no devolvió null");
});
await prueba("llave no extraíble", async () => {
  await crypto.subtle.exportKey("raw", llave.cifrado).then(() => { throw new Error("se pudo exportar"); }, () => {});
});

await prueba("distingue llave de canal", async () => {
  // app.js importa esTextoLlave: si falta la exportación, la PWA queda en blanco
  if (!esTextoLlave("lcs1-llave:00000000:x") || esTextoLlave("lindecode-vps-abc")) throw new Error("esTextoLlave");
});

await prueba("varias llaves: usa la del identificador", async () => {
  const otra = await importarLlave(bash(["nueva-llave"]));
  const r = await descifrar(mensaje, [otra, llave]);
  if (JSON.stringify(r) !== JSON.stringify(aviso)) throw new Error("no eligió la llave correcta");
});
await prueba("varias llaves: sin la del mensaje avisa SinLlave", async () => {
  const otra = await importarLlave(bash(["nueva-llave"]));
  await descifrar(mensaje, [otra]).then(() => { throw new Error("aceptó"); },
    (e) => { if (!(e instanceof SinLlave)) throw e; });
});

process.exit(fallos ? 1 : 0);


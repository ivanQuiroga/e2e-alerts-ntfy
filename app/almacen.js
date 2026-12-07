// Copyright (c) 2026 LindeCode S.A.S. y sus autores.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// almacen.js — configuración local en IndexedDB: tema ntfy y llave (CryptoKey no extraíbles).
// Nada sale del dispositivo.

const BD = "alertas-cifradas";
const TABLA = "config";

function abrir() {
  return new Promise((resolver, rechazar) => {
    const solicitud = indexedDB.open(BD, 1);
    solicitud.onupgradeneeded = () => solicitud.result.createObjectStore(TABLA);
    solicitud.onsuccess = () => resolver(solicitud.result);
    solicitud.onerror = () => rechazar(solicitud.error);
  });
}

async function operar(modo, accion) {
  const bd = await abrir();
  return new Promise((resolver, rechazar) => {
    const tx = bd.transaction(TABLA, modo);
    const solicitud = accion(tx.objectStore(TABLA));
    tx.oncomplete = () => resolver(solicitud?.result);
    tx.onerror = () => rechazar(tx.error);
  });
}

export const leer = (clave) => operar("readonly", (t) => t.get(clave));
export const guardar = (clave, valor) => operar("readwrite", (t) => t.put(valor, clave));
export const borrarTodo = () => operar("readwrite", (t) => t.clear());

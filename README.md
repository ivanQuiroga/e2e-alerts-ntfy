# e2e-alerts-ntfy

Cliente para leer en el teléfono avisos de seguridad de un servidor **cifrados de extremo a extremo**.
ntfy.sh solo transporta texto ilegible; el detalle se descifra en el dispositivo.

PWA en HTML, CSS y JavaScript sin frameworks ni dependencias: el cifrado usa WebCrypto, incluido en el navegador.
Funciona en Android y iPhone, se instala desde el navegador y no necesita tienda.

## Cómo funciona

```
Servidor (avisos)                   ntfy.sh                         Teléfono
 aviso JSON ─ cifra lcs1 ─────────▶ título genérico + texto cifrado ─▶ app ntfy: "Aviso de seguridad URGENTE"
                                                                       │ toque (Click)
                                                                       ▼
                                                  PWA: descarga los mensajes de 12 h del tema,
                                                  verifica y descifra con la llave local, muestra el detalle
```

- **Notificación:** la PWA se suscribe por Web Push de ntfy.sh (botón «Activar notificaciones»); solo muestra «Aviso de seguridad» y el nivel, nunca el detalle. En iPhone requiere iOS 16.4+ y la app añadida a la pantalla de inicio. La app oficial de ntfy sigue sirviendo como alternativa.
- **Detalle:** al tocarla se abre esta PWA, que descifra en el teléfono.
- **Llave:** se genera en el servidor, llega al teléfono por un QR que solo aparece en la terminal de administración y se guarda
  como `CryptoKey` no extraíble en IndexedDB. Nunca viaja por ntfy.
- **Rotación:** «Agregar llave» guarda la nueva sin borrar las anteriores (hasta 5); cada mensaje lleva el
  identificador de su llave y la PWA usa la que corresponde, así que los avisos viejos se siguen leyendo.
- **Formato:** [docs/formato.md](docs/formato.md) (`lcs1`: AES-256-CBC + HMAC-SHA256, cifrar y luego autenticar).

## Estructura

| Ruta | Contenido |
|---|---|
| `app/` | La PWA: `index.html`, `app.js` (pantallas y descarga), `cifrado.js` (formato lcs1), `almacen.js` (IndexedDB), `sw.js`, manifiesto, estilos e icono |
| `herramientas/emisor-lcs1.sh` | Emisor de referencia (bash + openssl) para integrar en el servidor |
| `tests/interop.mjs` | Prueba que emisor y cliente se entienden y que se rechazan mensajes alterados |
| `docs/formato.md` | Especificación del mensaje, la llave y los encabezados |

## Probar

```bash
node tests/interop.mjs          # requiere bash, openssl, xxd y basenc
```

Para abrir la PWA en local hace falta servirla por HTTP (WebCrypto e IndexedDB no funcionan en `file://`):

```bash
cd app && python -m http.server 8000     # http://localhost:8000
```

## Seguridad

Ver también [SECURITY.md](SECURITY.md) (cómo reportar fallos y límites de GitHub Pages).


- Solo código propio. La CSP permite conexiones únicamente a `https://ntfy.sh`; no hay scripts en línea ni recursos
  externos.
- Los avisos se muestran con `textContent`, nunca como HTML: pueden contener texto del atacante.
- La etiqueta HMAC se verifica antes de descifrar.
- Riesgo residual: quien controle el sitio desde donde se sirve la PWA puede cambiar su código y leer los avisos
  descifrados. Por eso se publica fuera del servidor vigilado.

## Publicación

GitHub Pages publica solo la carpeta `app/` (`.github/workflows/pages.yml`). El repositorio es público a propósito:
la seguridad no depende de que el código sea secreto. Lo secreto (la llave y el tema de ntfy) nunca está aquí.

URL: https://ivanquiroga.github.io/e2e-alerts-ntfy/

## Licencia

[MPL-2.0](LICENSE). Fuentes Manrope y DM Mono bajo SIL OFL 1.1 (`app/fuentes/`).

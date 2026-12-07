# Seguridad

## Reportar una vulnerabilidad

No abras un issue público. Usa **Security → Report a vulnerability** (aviso privado de GitHub) en este repositorio.
Respondemos en cuanto sea posible y publicamos la corrección con su explicación.

## Modelo de amenazas

- ntfy.sh y cualquier intermediario solo ven texto cifrado y autenticado (formato `lcs1`, [docs/formato.md](docs/formato.md)).
- La llave vive en el dispositivo como `CryptoKey` no extraíble; nunca viaja por ntfy ni está en este repositorio.
- Los avisos se insertan siempre con `textContent`: su contenido nunca se interpreta como HTML.
- Las notificaciones push solo dicen «Aviso de seguridad» y el nivel (se ven con la pantalla bloqueada); el detalle se
  descifra dentro de la app. El servicio push del navegador (Google, Apple, Mozilla) solo ve el mensaje cifrado.
- Riesgo residual: quien controle el sitio que sirve la PWA puede cambiar su código y leer los avisos descifrados.

## Límites de GitHub Pages

GitHub Pages no permite cabeceras HTTP propias. Por eso:

| Control | Estado | Mitigación |
|---|---|---|
| Content-Security-Policy | En `<meta>` | Solo código propio; conexiones solo a `https://ntfy.sh` |
| `frame-ancestors` / `X-Frame-Options` | No disponible (no funciona en `<meta>`) | `app.js` se niega a ejecutarse dentro de un marco |
| HSTS | Lo pone GitHub para `github.io` | — |
| Permissions-Policy | No disponible | La cámara solo se pide al pulsar «Leer código QR» |
| Referrer-Policy | En `<meta>` y `referrerPolicy: no-referrer` en las peticiones | — |

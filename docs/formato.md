# Formato del mensaje cifrado — `lcs1`

Referencia única del formato. El emisor (el script de avisos del servidor) y este cliente
deben coincidir exactamente. Cualquier cambio incompatible crea una versión nueva (`lcs2`); el cliente acepta las
versiones que conoce y rechaza el resto.

## Llave

- 64 bytes aleatorios: los primeros 32 son la llave de cifrado (AES-256), los últimos 32 la de autenticación
  (HMAC-SHA256). Nunca se usa la misma llave para las dos cosas.
- Se genera en el servidor (`openssl rand 64`) y se guarda con `systemd-creds` (cifrada en reposo, entregada al
  servicio en `/run/…` de solo lectura). Nunca en archivos de configuración ni en el repositorio.
- Se transfiere al teléfono como texto `lcs1-llave:<id>:<base64url de los 64 bytes>`, mostrado en un QR **solo en
  la terminal** de administración. `<id>` es un identificador corto (8 hex) para poder rotar la llave.
- En el cliente se importa como `CryptoKey` **no extraíble** y se guarda en IndexedDB: el JavaScript de la página
  puede usarla, pero no leer sus bytes.

## Mensaje

Lo que se publica en ntfy (campo `message`):

```
lcs1.<id-llave>.<base64url( iv[16] || cifrado || etiqueta[32] )>
```

- `iv`: 16 bytes aleatorios por mensaje.
- `cifrado`: AES-256-CBC con relleno PKCS#7 del texto claro.
- `etiqueta`: HMAC-SHA256 con la llave de autenticación sobre `"lcs1." || id-llave || "." || iv || cifrado`
  (cifrar y luego autenticar). El cliente **verifica la etiqueta antes de descifrar** y descarta el mensaje si no
  coincide.

Encabezados ntfy, que viajan **en claro** y por eso no llevan detalle:

| Encabezado | Valor |
|---|---|
| `Title` | `Aviso de seguridad` / `… importante` / `… URGENTE` |
| `Priority` | `default` / `high` / `urgent` |
| `Tags` | `warning` |
| `Click` | URL de la PWA (`…/#ultimo`) para abrirla al tocar la notificación |

## Texto claro

JSON UTF-8:

```json
{
  "v": 1,
  "ts": 1765090091,
  "host": "servidor-1",
  "tipo": "acceso-ssh | sudo | rce | egreso | critica | revision",
  "prioridad": "default | high | urgent",
  "titulo": "servidor-1: acceso SSH de operador",
  "cuerpo": "Acceso SSH aceptado\nCuenta: operador\nIP: …"
}
```

El cliente muestra `cuerpo` como **texto** (nunca como HTML): un aviso puede contener texto del atacante.

## Emisor (bosquejo para `notificar`)

```bash
# llave: 128 hex (64 bytes) desde systemd-creds; id: 8 hex
enc=${llave_hex:0:64}; mac=${llave_hex:64:64}
iv=$(openssl rand -hex 16)
cif=$(printf '%s' "$json" | openssl enc -aes-256-cbc -K "$enc" -iv "$iv" | xxd -p -c 0)
tag=$( { printf 'lcs1.%s.' "$id"; printf '%s%s' "$iv" "$cif" | xxd -r -p; } \
       | openssl dgst -sha256 -mac HMAC -macopt "hexkey:$mac" -binary | xxd -p -c 0)
msg="lcs1.$id.$(printf '%s%s%s' "$iv" "$cif" "$tag" | xxd -r -p | basenc --base64url -w0 | tr -d '=')"
```

## Vectores de prueba

Pendiente: generar con el emisor real y verificar en `tests/vectores.html` antes de activar el cifrado.

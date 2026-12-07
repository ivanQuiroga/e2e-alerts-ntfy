#!/usr/bin/env bash
# Copyright (c) 2026 LindeCode S.A.S. y sus autores.
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.
# emisor-lcs1.sh — implementación de referencia del emisor (docs/formato.md). La misma lógica irá en
# el script de avisos del servidor. Sirve para generar vectores de prueba.
#
#   emisor-lcs1.sh nueva-llave                 → imprime "lcs1-llave:<id>:<base64url>"
#   emisor-lcs1.sh cifrar <texto-llave>        → lee el JSON por stdin e imprime el mensaje lcs1
set -euo pipefail

b64url() { basenc --base64url -w0 | tr -d '='; }

case "${1:-}" in
  nueva-llave)
    id=$(openssl rand -hex 4)
    printf 'lcs1-llave:%s:%s\n' "$id" "$(openssl rand 64 | b64url)"
    ;;
  cifrar)
    texto=${2:?falta la llave}
    id=$(cut -d: -f2 <<<"$texto")
    b64=$(cut -d: -f3 <<<"$texto" | tr '_-' '/+')
    while (( ${#b64} % 4 )); do b64+="="; done
    llave_hex=$(base64 -d <<<"$b64" | xxd -p -c 0)
    [[ ${#llave_hex} -eq 128 ]] || { echo "llave inválida" >&2; exit 1; }
    k_cif=${llave_hex:0:64}; k_mac=${llave_hex:64:64}
    iv=$(openssl rand -hex 16)
    cif=$(openssl enc -aes-256-cbc -K "$k_cif" -iv "$iv" | xxd -p -c 0)
    tag=$({ printf 'lcs1.%s.' "$id"; printf '%s%s' "$iv" "$cif" | xxd -r -p; } \
          | openssl dgst -sha256 -mac HMAC -macopt "hexkey:$k_mac" -binary | xxd -p -c 0)
    printf 'lcs1.%s.%s\n' "$id" "$(printf '%s%s%s' "$iv" "$cif" "$tag" | xxd -r -p | b64url)"
    ;;
  *) echo "Uso: $0 nueva-llave | cifrar <texto-llave> < aviso.json" >&2; exit 1 ;;
esac

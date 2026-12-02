#!/usr/bin/env bash
set -eu
: "${COCINA_API_TOKEN:?Define COCINA_API_TOKEN}"
base="${COCINA_API_BASE:-http://127.0.0.1:3000/api}"
curl --silent --show-error --fail-with-body --max-time 10 \
  -H "Authorization: Bearer ${COCINA_API_TOKEN}" \
  "${base%/}/reportes/compras?desde=2026-11-29&hasta=2026-11-29&proveedorId=2&estado=RECIBIDA_PARCIAL"

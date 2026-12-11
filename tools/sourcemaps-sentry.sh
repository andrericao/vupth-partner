#!/usr/bin/env bash
# sentry-sourcemaps-ota (DEC-277, 01/12): depois de cada `eas update`, manda os
# source maps do bundle (pasta dist/) ao Sentry. O Metro do Sentry
# (metro.config.js) grava o Debug ID no bundle e no mapa: e ele que casa o erro
# com o arquivo e a linha reais, seja qual for o OTA. O release segue = commit
# (src/lib/sentry.ts). Org e projeto vem do plugin do app.json.
#
# SENTRY_AUTH_TOKEN so no ambiente (secret do GitHub Actions ou export no PC),
# nunca no repositorio. Sem ele: aviso amarelo e o OTA segue publicado.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -z "${SENTRY_AUTH_TOKEN:-}" ]; then
  echo "::warning::SENTRY_AUTH_TOKEN ausente: os source maps deste OTA NAO foram ao Sentry (o erro aparece minificado)."
  exit 0
fi
if [ ! -d dist ]; then
  echo "::error::sem a pasta dist/: rode depois do eas update (ele gera o bundle e os mapas ali)."
  exit 1
fi
npx sentry-expo-upload-sourcemaps dist

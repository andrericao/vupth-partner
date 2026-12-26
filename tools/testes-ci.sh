#!/usr/bin/env bash
# teste-igual-ao-github (DEC-286, 01/12): os MESMOS passos no PC (pre-push) e no
# GitHub (ci.yml): um chama este arquivo, o outro tambem. Uniao do que cada lado
# fazia; nenhum passo saiu:
#   1. lint (eslint --max-warnings 0)   3. jest --ci --coverage --bail (piso de cobertura)
#   2. typecheck (tsc --noEmit)          4. expo-doctor
# Iguais ao GitHub: TZ=UTC e sem o .env do PC (EXPO_PUBLIC_API_ENV e
# EXPO_PUBLIC_API_LOCAL_IP so existem no PC; os testes nao podem depender deles).
# testes-da-noite (DEC-293, 02/12): dois modos.
#   bash tools/testes-ci.sh                     completo (noite, dev -> main, push da main)
#   bash tools/testes-ci.sh --afetados <base>   PR para a dev, pre-push e teste do PC:
#     lint e typecheck completos; jest so dos testes afetados (--changedSince <base>)
#     e os que leem o codigo como texto (nao ha import, e o jest nao os liga a mudanca:
#     noite vermelha de 26/12);
#     sem o piso de cobertura (o piso e global e nao fecha num recorte);
#     expo-doctor so se mudou dependencia ou config do app.
# Travado em src/__tests__/projeto/testesCi.test.ts.
set -euo pipefail
cd "$(dirname "$0")/.."

export TZ=UTC
export EXPO_NO_DOTENV=1
unset EXPO_PUBLIC_API_ENV EXPO_PUBLIC_API_LOCAL_IP
# No pre-push o git exporta GIT_DIR: o git dos testes que montam um repositorio de mentira
# iria para o de verdade.
# shellcheck disable=SC2046 # um nome por palavra
unset $(git rev-parse --local-env-vars)

BASE=""
if [[ "${1:-}" == "--afetados" ]]; then
  BASE="${2:?uso: testes-ci.sh --afetados <base>}"
  git rev-parse --verify --quiet "$BASE^{commit}" >/dev/null || {
    echo "[testes-ci] base $BASE nao existe aqui: roda o completo"
    BASE=""
  }
fi

passo() {
  echo "──────────────────────────────────────────────"
  echo "[testes-ci] $1"
  echo "──────────────────────────────────────────────"
}

passo "1/4  lint (eslint --max-warnings 0)"
npx eslint . --max-warnings 0

passo "2/4  typecheck (tsc --noEmit)"
npx tsc --noEmit

if [[ -z "$BASE" ]]; then
  passo "3/4  testes + cobertura (jest, completo)"
  npx jest --ci --coverage --bail --passWithNoTests --cacheDirectory "${TMPDIR:-/tmp}/jest-cache"

  passo "4/4  config (expo-doctor)"
  npx expo-doctor
else
  passo "3/4  testes afetados desde $BASE (jest --changedSince)"
  npx jest --ci --bail --passWithNoTests --cacheDirectory "${TMPDIR:-/tmp}/jest-cache" --changedSince "$BASE"

  LEITORES="$(grep -rlE 'readFileSync|readdirSync' src app --include='*.test.ts' --include='*.test.tsx')"
  passo "3b/4 testes que leem o codigo como texto ($(wc -l <<<"$LEITORES"), sem parar no primeiro erro)"
  # shellcheck disable=SC2086 # um caminho por palavra; nenhum tem espaco
  npx jest --ci --cacheDirectory "${TMPDIR:-/tmp}/jest-cache" --runTestsByPath $LEITORES

  if git diff --name-only "$BASE"...HEAD | grep -qE '^(package(-lock)?\.json|app\.(json|config\.(js|ts))|eas\.json)$'; then
    passo "4/4  config (expo-doctor): dependencia ou config mudou"
    npx expo-doctor
  else
    passo "4/4  config (expo-doctor): pulado, nada de dependencia ou config mudou"
  fi
fi

passo "OK - tudo verde"

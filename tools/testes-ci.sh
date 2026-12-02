#!/usr/bin/env bash
# teste-igual-ao-github (DEC-286, 01/12): os MESMOS passos no PC (pre-push) e no
# GitHub (ci.yml): um chama este arquivo, o outro tambem. Uniao do que cada lado
# fazia; nenhum passo saiu:
#   1. lint (eslint --max-warnings 0)   3. jest --ci --coverage --bail (piso de cobertura)
#   2. typecheck (tsc --noEmit)          4. expo-doctor
# Iguais ao GitHub: TZ=UTC e sem o .env do PC (EXPO_PUBLIC_API_ENV e
# EXPO_PUBLIC_API_LOCAL_IP so existem no PC; os testes nao podem depender deles).
# Travado em src/__tests__/projeto/testesCi.test.ts.
set -euo pipefail
cd "$(dirname "$0")/.."

export TZ=UTC
export EXPO_NO_DOTENV=1
unset EXPO_PUBLIC_API_ENV EXPO_PUBLIC_API_LOCAL_IP

passo() {
  echo "──────────────────────────────────────────────"
  echo "[testes-ci] $1"
  echo "──────────────────────────────────────────────"
}

passo "1/4  lint (eslint --max-warnings 0)"
npx eslint . --max-warnings 0

passo "2/4  typecheck (tsc --noEmit)"
npx tsc --noEmit

passo "3/4  testes + cobertura (jest)"
npx jest --ci --coverage --bail --passWithNoTests --cacheDirectory /tmp/jest-cache

passo "4/4  config (expo-doctor)"
npx expo-doctor

passo "OK - tudo verde"

#!/usr/bin/env bash
# app-de-teste (DEC-349, como o Client): publica a branch de um item no canal "teste", que so
# o APK "VUPTH teste" (com.vupth.partner.teste) recebe. O preview continua so com a dev.
#
#   bash tools/ota-teste.sh            # na branch feat/... ou fix/..., limpa e com a origin/dev dentro
#   bash tools/ota-teste.sh --simular  # confere tudo, sem publicar
#
# O runtime e a versao do app (app.json, runtimeVersion appVersion): o OTA so chega ao APK de
# teste da mesma versao. Para os testes: EAS e RAIZ trocaveis por env.
set -euo pipefail

RAIZ="${RAIZ:-$(cd "$(dirname "$0")/.." && pwd)}"
EAS="${EAS:-npx --yes eas-cli}"

recusar() { echo "❌ $*" >&2; exit 1; }

case "${1:-}" in "" | --simular) ;; *) recusar "opção desconhecida: $1 (use --simular ou nada)" ;; esac

cd "$RAIZ"
ramo="$(git rev-parse --abbrev-ref HEAD)"
case "$ramo" in feat/* | fix/*) ;; *) recusar "está na '$ramo': o canal teste recebe só a branch de um item" ;; esac
[[ -z "$(git status --porcelain)" ]] || recusar "há mudança não commitada"
git fetch -q origin dev || recusar "não consegui buscar a origin/dev"
git merge-base --is-ancestor origin/dev HEAD || recusar "a origin/dev não está contida na branch: traga a dev (git merge origin/dev)"

commit="$(git log -1 --format='%h %s')"
echo "Canal: teste · branch $ramo · $commit"
[[ "${1:-}" != "--simular" ]] || exit 0

APP_VARIANT=teste EXPO_PUBLIC_API_ENV=staging $EAS update --branch teste --platform android --message "$commit" --non-interactive ||
  recusar "o EAS Update falhou"
echo "✅ Publicado. No VUPTH teste: feche e abra o app duas vezes."

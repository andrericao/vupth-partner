#!/usr/bin/env bash
# guarda-nao-avisou-preview (25/11): antes de publicar o OTA, o CI confere se existe
# algum build TERMINADO no canal com o mesmo runtime (Android). Sem nenhum, o OTA sai
# mas nenhum aparelho o recebe: o passo avisa "falta build novo" (aviso amarelo no run
# e no resumo do job) em vez de ficar verde calado.
#
# A DEC-152 (runtime por fingerprint) so PROTEGE o aparelho: um OTA de outro runtime
# nunca e aplicado. Ela nao diz se ha build para o OTA novo; isto aqui diz.
#
# Uso: tools/guarda-ota.sh <canal>   (preview na dev, com APP_VARIANT=preview; production na main)
# Nunca reprova o CI: sem rede ou sem login no EAS, avisa que nao deu para conferir.
set -uo pipefail

canal="${1:?uso: tools/guarda-ota.sh <canal>}"

runtime=$(npx expo-updates runtimeversion:resolve --platform android 2>/dev/null |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).runtimeVersion||"")}catch{}})')

resumo() { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "$1" >> "$GITHUB_STEP_SUMMARY"; return 0; }

if [ -z "$runtime" ]; then
  echo "::warning title=Guarda do OTA (${canal})::nao deu para calcular o runtime; confira a mao no eas build:list."
  exit 0
fi

lista=$(eas build:list --platform android --channel "$canal" --runtime-version "$runtime" \
  --status finished --limit 1 --json --non-interactive 2>/dev/null)
builds=$(printf '%s' "$lista" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);process.stdout.write(String(Array.isArray(j)?j.length:-1))}catch{process.stdout.write("-1")}})')

if [ "$builds" = "-1" ]; then
  echo "::warning title=Guarda do OTA (${canal})::nao deu para listar os builds do EAS; runtime ${runtime}. Confira a mao."
  exit 0
fi

if [ "$builds" = "0" ]; then
  msg="FALTA BUILD NOVO: nenhum build ${canal} (Android) tem o runtime ${runtime}. Este OTA sai, mas nenhum aparelho instalado o recebe. Faca: eas build -p android --profile ${canal}."
  echo "::warning title=Falta build novo (${canal})::${msg}"
  resumo "### ⚠️ ${msg}"
  exit 0
fi

echo "Guarda do OTA (${canal}): ha build com o runtime ${runtime}; o OTA chega aos aparelhos."
resumo "Guarda do OTA (${canal}): build com o runtime \`${runtime}\` encontrado."

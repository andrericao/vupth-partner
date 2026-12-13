#!/usr/bin/env bash
# script-app-de-teste (DEC-285, 01/12): um comando para o Andre gerar e instalar
# o app de teste do Partner (perfil preview do EAS: com.vupth.partner.preview,
# API de staging, canal preview).
#
# Uso, da pasta do repositorio:
#   bash tools/app-de-teste.sh            # confere, pergunta "sim", gera e instala
#   bash tools/app-de-teste.sh --simular  # mostra os passos, sem gerar nada
#   bash tools/app-de-teste.sh --teste    # o APK "VUPTH teste" (com.vupth.partner.teste, canal teste),
#                                         # que recebe a branch do item pelo tools/ota-teste.sh (DEC-349);
#                                         # vale junto do --simular
#
# - So segue na dev limpa e igual a origin/dev (o app sai do commit que esta no GitHub).
# - Instala sozinho so com exatamente UM aparelho no adb; senao, mostra o link.
# - Nao grava login nem token: usa o eas ja logado (ou EXPO_TOKEN do ambiente).
# Teste: src/__tests__/projeto/appDeTeste.test.ts (EAS, ADB e RAIZ trocaveis por env).
set -euo pipefail

PERFIL="preview"
RAIZ="${RAIZ:-$(cd "$(dirname "$0")/.." && pwd)}"

recusar() { echo "❌ $*" >&2; exit 1; }

modo=""
for opcao in "$@"; do
  case "$opcao" in
    --simular) modo="--simular" ;;
    --teste) PERFIL="teste" ;;
    *) recusar "opção desconhecida: $opcao (use --simular, --teste ou nada)" ;;
  esac
done
(( $# <= 2 )) || recusar "argumentos demais"
PACOTE="com.vupth.partner.$PERFIL"
# runtime-do-preview (13/12): o eas.json entra no fingerprint; o perfil teste so volta
# junto do proximo build do preview. Sem ele, o --teste nao tem o que gerar.
if [[ "$PERFIL" == "teste" ]] && ! grep -q '"teste"' "$RAIZ/eas.json" 2>/dev/null; then
  recusar "o perfil teste ainda não está no eas.json: ele volta junto do próximo build do preview (Próximo build, aba Partner)"
fi

achar_eas() {
  if [[ -n "${EAS:-}" ]]; then echo "$EAS"; return; fi
  command -v eas 2>/dev/null || ls -1 "$HOME"/.nvm/versions/node/*/bin/eas 2>/dev/null | tail -1 || true
}
ADB="${ADB:-adb}"

ramo="$(git -C "$RAIZ" branch --show-current)"
[[ "$ramo" == "dev" ]] || recusar "o app de teste sai da dev; você está na '$ramo' (git switch dev)"
[[ -z "$(git -C "$RAIZ" status --porcelain)" ]] || recusar "há arquivo alterado ou novo (git status); o app sairia diferente do GitHub"
git -C "$RAIZ" fetch -q origin dev 2>/dev/null || recusar "sem acesso ao GitHub (git fetch); tente de novo"
local_sha="$(git -C "$RAIZ" rev-parse HEAD)"
remoto_sha="$(git -C "$RAIZ" rev-parse origin/dev)"
[[ "$local_sha" == "$remoto_sha" ]] || recusar "a dev local não é a do GitHub ($(git -C "$RAIZ" rev-parse --short HEAD) × $(git -C "$RAIZ" rev-parse --short origin/dev)); faça git pull"

commit="$(git -C "$RAIZ" log -1 --format='%h %s')"
echo "📱 App:    VUPTH $PERFIL ($PACOTE)"
echo "🧪 Perfil: $PERFIL (API de staging, canal $PERFIL)"
echo "🔖 Commit: $commit"

if [[ "$modo" == "--simular" ]]; then
  echo "Passos (simulação, nada é gerado):"
  echo "  1. eas build --profile $PERFIL --platform android --non-interactive --wait --json"
  echo "  2. um aparelho no adb: baixa o APK e roda adb install -r; senão, mostra o link"
  exit 0
fi

eas_bin="$(achar_eas)"
[[ -n "$eas_bin" ]] || recusar "o eas-cli não está instalado neste computador"

read -r -p "Gerar e instalar este app? Digite sim: " resposta
[[ "$resposta" == "sim" ]] || recusar "cancelado (a resposta não foi 'sim')"

echo "⏳ Gerando no EAS (leva uns 15 min)…"
saida="$(cd "$RAIZ" && "$eas_bin" build --profile "$PERFIL" --platform android --non-interactive --wait --json)"
link="$(printf '%s' "$saida" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const b=JSON.parse(s);const x=Array.isArray(b)?b[0]:b;process.stdout.write((x&&x.artifacts&&(x.artifacts.applicationArchiveUrl||x.artifacts.buildUrl))||"")})')"
[[ -n "$link" ]] || recusar "o EAS não devolveu o link do APK; veja em expo.dev → Builds"

aparelhos="$("$ADB" devices 2>/dev/null | awk 'NR>1 && $2=="device"' | wc -l | tr -d ' ')"
if [[ "$aparelhos" == "1" ]]; then
  apk="$(mktemp --suffix=.apk)"
  trap 'rm -f "$apk"' EXIT
  curl -fsSL "$link" -o "$apk" || recusar "não deu para baixar o APK; instale pelo link: $link"
  "$ADB" install -r "$apk"
  echo "✅ Instalado no aparelho: $PACOTE ($commit)"
else
  echo "ℹ️  $aparelhos aparelho(s) no adb (precisa de exatamente 1). Instale pelo link:"
  echo "$link"
fi

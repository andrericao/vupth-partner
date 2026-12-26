#!/bin/bash
# testar-com-fonte-ampliada (DEC-568): aumenta a fonte do celular so durante a bateria.
#   fonte.sh aumentar 1.3   guarda o tamanho de agora e troca
#   fonte.sh devolver       volta ao guardado (sem nada guardado, nao mexe)
# O valor de antes fica no HOME, nao na pasta: se a bateria for morta no meio, a proxima
# rodada, de qualquer copia do repositorio, devolve antes de comecar. O arquivo e o mesmo do
# Client: assim uma equipe nao guarda a fonte ampliada da outra como se fosse a do dono do celular.
export PATH="$PATH:$HOME/Android/Sdk/platform-tools"
BASE="${VUPTH_FONTE_ANTES:-$HOME/.cache/vupth-fonte-antes}"
ARQ="$BASE-${ANDROID_SERIAL:-$(adb get-serialno </dev/null 2>/dev/null | tr -d '\r')}"
# O Client sem --device grava como "unico".
[ -f "$ARQ" ] || [ ! -f "$BASE-unico" ] || ARQ="$BASE-unico"
ler() { adb shell settings get system font_scale </dev/null | tr -d '\r'; }

case "$1" in
  aumentar)
    if ! [[ "$2" =~ ^(1(\.[0-9]+)?|2(\.0+)?)$ ]]; then
      echo "ERRO: --fonte pede um tamanho de 1.0 a 2.0 (1.0 e o padrao do Android)."; exit 1
    fi
    if [ ! -f "$ARQ" ]; then
      antes=$(ler)
      [[ "$antes" =~ ^([0-9]+(\.[0-9]+)?|null)$ ]] || { echo "ERRO: nao li a fonte do celular; nada mudou."; exit 1; }
      mkdir -p "$(dirname "$ARQ")" && echo "$antes" > "$ARQ" || { echo "ERRO: nao guardei a fonte de antes; nada mudou."; exit 1; }
    fi
    adb shell settings put system font_scale "$2" </dev/null
    [ "$(ler)" = "$2" ] || { echo "ERRO: o celular nao aceitou a fonte $2."; exit 1; }
    echo "Fonte do celular em $2 (antes: $(cat "$ARQ")): OK" ;;
  devolver)
    [ -f "$ARQ" ] || exit 0
    antes=$(cat "$ARQ")
    if [ "$antes" = "null" ]; then
      adb shell settings delete system font_scale </dev/null >/dev/null
    else
      adb shell settings put system font_scale "$antes" </dev/null
    fi
    if [ "$(ler)" = "$antes" ]; then
      rm -f "$ARQ"; echo "Fonte do celular de volta em $antes."
    else
      echo "ERRO: a fonte do celular NAO voltou para $antes. Ligue o cabo e rode: bash .maestro/fonte.sh devolver"; exit 1
    fi ;;
  *) echo "uso: fonte.sh aumentar <1.0 a 2.0> | devolver"; exit 1 ;;
esac

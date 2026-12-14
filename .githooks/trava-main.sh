#!/usr/bin/env sh
#
# bloquear-push-na-main (DEC-284, 01/12): a main so recebe por PR do Andre.
# O git entrega ao pre-push, pela entrada padrao, uma linha por ref enviada:
#   <ref local> <sha local> <ref remota> <sha remoto>
# Qualquer destino refs/heads/main e recusado ANTES dos testes. Branch e dev
# seguem como antes. Nao use --no-verify.
while read -r _ref_local _sha_local ref_remota _sha_remoto; do
  if [ "$ref_remota" = "refs/heads/main" ]; then
    echo "[pre-push] a main só recebe por PR do André" >&2
    exit 1
  fi
done
exit 0

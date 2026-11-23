import { useEffect } from "react";
import { Platform } from "react-native";
import { espelharNaWeb, pedirEsquemaAoSistema } from "@lib/aplicarTema";
import { useTema } from "@hooks/useTema";
import { ESCURO_LIBERADO } from "@theme/liberacao";

/**
 * Chamado UMA vez, no layout raiz: leva o tema escolhido ao sistema e, na web,
 * ao <html>. Sem a liberacao do escuro (DEC-229) fixa o claro no sistema.
 */
export function useAplicarTema(): void {
  const { tema, preferencia, cores, vars } = useTema();

  useEffect(() => {
    // Oculto: fixa o claro no sistema, senao teclado e caixas nativas seguem o aparelho escuro.
    pedirEsquemaAoSistema(ESCURO_LIBERADO ? preferencia : "claro");
  }, [preferencia]);

  useEffect(() => {
    if (ESCURO_LIBERADO && Platform.OS === "web") espelharNaWeb(tema, cores, vars);
  }, [tema, cores, vars]);
}

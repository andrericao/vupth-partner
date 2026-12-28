import { useCallback } from "react";
import { router } from "expo-router";
import { antesDeTrabalhar } from "@lib/abrirHoje";
import { statusDoProfissional } from "@lib/workStatus";
import { useProfessionalStore } from "@store/professional.store";

/**
 * Uma regra só para a Fila e as Opções da fila (DEC-473 e 476): antes de ficar "Trabalhando" num dia
 * fechado, avisa e leva a "Horário de hoje". Devolve `true` quando a tela segue como sempre.
 */
export function useDiaFechado(tela: "queue" | "queue-options"): () => Promise<boolean> {
  return useCallback(async () => {
    const eu = useProfessionalStore.getState().professional;
    const passo = await antesDeTrabalhar(statusDoProfissional(eu), eu?.operation_mode ?? "QUEUE");
    if (passo === "abrir") router.push(`/(professional)/horario-de-hoje?from=${tela}` as any);
    return passo === "seguir";
  }, [tela]);
}

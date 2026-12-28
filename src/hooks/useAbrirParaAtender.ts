import { useCallback, useRef } from "react";
import { router } from "expo-router";
import { useConfirmarAbertura } from "@hooks/useConfirmarAbertura";
import { useProfessionalsWithQueueQuery } from "@hooks/useQueuePolling";
import { antesDeTrabalhar } from "@lib/abrirHoje";
import { statusDoProfissional } from "@lib/workStatus";
import { useProfessionalStore } from "@store/professional.store";

/**
 * aceitar-exige-abrir-a-loja (DEC-587): aceitar o pedido de hoje estando "Fora" comeca o trabalho dele, e
 * por isso pergunta o mesmo que o botao de status (DEC-582). A ordem importa: perguntar, aceitar e so
 * depois abrir. `podeAceitar` falso = "Agora não": o pedido continua esperando.
 *
 * Dia fechado (DEC-473): a pergunta e a dele, e `abrir` leva a "Horário de hoje". So depois do aceite:
 * abrir o dia antes encerra os pedidos de hoje, inclusive o que ia ser aceito.
 */
export function useAbrirParaAtender() {
  const { perguntar, modal } = useConfirmarAbertura();
  const loja = useProfessionalStore((s) => s.professional?.establishment_id) ?? null;
  const { data } = useProfessionalsWithQueueQuery(loja);
  const aberta = data?.open_status === "OPEN";
  const fuso = data?.time_zone;
  const diaFechado = useRef(false);
  const podeAceitar = useCallback(async () => {
    diaFechado.current = false;
    const eu = useProfessionalStore.getState().professional;
    const status = statusDoProfissional(eu) ?? "indisponivel";
    if (status !== "indisponivel") return true;
    const passo = await antesDeTrabalhar(status, eu?.operation_mode ?? "QUEUE");
    diaFechado.current = passo === "abrir";
    if (passo !== "seguir") return passo === "abrir";
    return (await perguntar(aberta, fuso)) !== "parar";
  }, [perguntar, aberta, fuso]);
  /** Depois do aceite: poe para trabalhar ou, em dia fechado, leva a "Horário de hoje" e devolve `true`. */
  const abrir = useCallback(async () => {
    if (!diaFechado.current) {
      await useProfessionalStore.getState().updateMyStatus("WORKING");
      return false;
    }
    diaFechado.current = false;
    router.push("/(professional)/horario-de-hoje?from=queue" as any);
    return true;
  }, []);
  return { podeAceitar, abrir, modal };
}

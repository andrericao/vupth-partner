import { useCallback } from "react";
import { useConfirmarAbertura } from "@hooks/useConfirmarAbertura";
import { useProfessionalsWithQueueQuery } from "@hooks/useQueuePolling";
import { statusDoProfissional } from "@lib/workStatus";
import { useProfessionalStore } from "@store/professional.store";

/**
 * aceitar-exige-abrir-a-loja (DEC-587): aceitar o pedido de hoje estando "Fora" comeca o trabalho dele, e
 * por isso pergunta o mesmo que o botao de status (DEC-582). A ordem importa: perguntar, aceitar e so
 * depois abrir. `podeAceitar` falso = "Agora não": o pedido continua esperando.
 */
export function useAbrirParaAtender() {
  const { perguntar, modal } = useConfirmarAbertura();
  const loja = useProfessionalStore((s) => s.professional?.establishment_id) ?? null;
  const { data } = useProfessionalsWithQueueQuery(loja);
  const aberta = data?.open_status === "OPEN";
  const fuso = data?.time_zone;
  const podeAceitar = useCallback(async () => {
    const status = statusDoProfissional(useProfessionalStore.getState().professional) ?? "indisponivel";
    return status !== "indisponivel" || (await perguntar(aberta, fuso)) !== "parar";
  }, [perguntar, aberta, fuso]);
  return { podeAceitar, modal };
}

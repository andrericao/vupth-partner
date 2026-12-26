import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { hojeDaLoja } from "@lib/fusoDaLoja";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";

/**
 * O "hoje" dos periodos (Hoje, 7, 30 dias) e o da LOJA, nao o do celular (fuso-da-loja, DEC-519): o
 * servidor le as datas no fuso dela. Usa a leitura da Fila que o app ja tem, sem pedir nada; sem ela,
 * Brasilia. Devolve uma funcao estavel: o dia e lido na hora do pedido, e nao quando a tela montou.
 */
export function useHojeDaLoja(perfil: "profissional" | "dono"): () => Date {
  const cliente = useQueryClient();
  const doProfissional = useProfessionalStore((s) => s.professional?.establishment_id) ?? null;
  const doDono = useEstablishmentStore((s) => s.establishment?.id) ?? null;
  const loja = perfil === "dono" ? doDono : doProfissional;
  return useCallback(
    () => hojeDaLoja(cliente.getQueryData<{ time_zone?: string | null }>(["professionals-with-queue", loja])?.time_zone),
    [cliente, loja]
  );
}

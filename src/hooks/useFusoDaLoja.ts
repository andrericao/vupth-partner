import { mesmaHoraDaLoja } from "@lib/fusoDaLoja";
import { useProfessionalsWithQueueQuery } from "@hooks/useQueuePolling";
import { useProfessionalStore } from "@store/professional.store";

/**
 * O fuso da loja em que o profissional atende (DEC-519). Mesmo cache da Fila; campo ausente = Brasilia.
 * `pronto` falso = a loja ainda nao foi lida: nao gravar hora digitada, ela sairia no fuso errado.
 */
export function useFusoDaLoja(): { fuso: string | null; pronto: boolean; outraHora: boolean } {
  const establishmentId = useProfessionalStore((s) => s.professional?.establishment_id) ?? null;
  const { data } = useProfessionalsWithQueueQuery(establishmentId);
  const fuso = data?.time_zone ?? null;
  return { fuso, pronto: !establishmentId || data !== undefined, outraHora: !mesmaHoraDaLoja(new Date(), fuso) };
}

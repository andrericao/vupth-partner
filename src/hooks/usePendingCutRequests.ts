import { useQuery } from "@tanstack/react-query";
import { useProfessionalStore } from "@store/professional.store";
import { useAttendanceStore } from "@store/attendance.store";
import { usePedidosValidos } from "@hooks/usePedidosValidos";
import type { CutRequestResponse } from "@lib/types";

/**
 * Pedidos de encaixe (C2) ainda aguardando decisao.
 *
 * Extraido porque a MESMA query estava copiada em `queue.tsx` e
 * `queue-options.tsx`, e agora o rodape tambem precisa dela (a aba Encaixes
 * leva badge de contagem no Pencil). Tres copias da mesma logica de expiracao
 * seria pedir pra elas divergirem.
 *
 * Mesma `queryKey` das telas de proposito: o React Query compartilha o cache,
 * entao o rodape nao gera requisicao extra e o badge acompanha a lista.
 * O WS pessoal (eventos `CUT_*`, assinado no useQueueSocket) invalida a query;
 * o refetch de 30s e o fallback pra socket caido.
 */
export function usePendingCutRequests(): {
  count: number;
  pending: CutRequestResponse[];
  /**
   * O MESMO relogio usado para filtrar os expirados. Sai daqui porque quem
   * mostra "expira em N min" precisa medir contra o mesmo instante — e chamar
   * `Date.now()` na tela e impuro (react-hooks/purity), a regra que este hook
   * ja respeitava sozinho.
   */
  nowMs: number;
} {
  const professional = useProfessionalStore((s) => s.professional);
  const fetchCutRequests = useAttendanceStore((s) => s.fetchCutRequests);

  const profId = professional?.id;
  const establishmentId = professional?.establishment_id ?? null;

  const { data, dataUpdatedAt } = useQuery({
    queryKey: ["cut-requests", profId],
    queryFn: () => fetchCutRequests(),
    enabled: !!profId && !!establishmentId,
    refetchInterval: 30000,
  });

  const { pending, nowMs } = usePedidosValidos(data, dataUpdatedAt);
  return { count: pending.length, pending, nowMs };
}

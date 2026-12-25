import { useEffect, useState } from "react";
import { activeCutRequests } from "@lib/cutRequests";
import type { CutRequestResponse } from "@lib/types";

export const PASSO_DO_RELOGIO_MS = 15_000;

/**
 * Os pedidos que ainda valem, com o relogio que decide isso. Antes o relogio so andava quando a busca dava
 * certo: sem rede, o pedido vencido seguia no rodape e na lista (faltas-de-teste, 24/12). Agora ele anda
 * sozinho enquanto ha pedido com prazo. `ultimaBusca` (dataUpdatedAt) o acerta quando a lista chega.
 */
export function usePedidosValidos(
  lista: CutRequestResponse[] | null | undefined,
  ultimaBusca: number
): { pending: CutRequestResponse[]; nowMs: number } {
  // Date.now() no render e impuro (react-hooks/purity): a hora fica em estado.
  const [relogio, setRelogio] = useState(() => Date.now());
  const nowMs = Math.max(relogio, ultimaBusca);
  const pending = activeCutRequests(lista, nowMs);
  const temPrazo = pending.some((p) => p.expires_at !== null);

  useEffect(() => {
    if (!temPrazo) return;
    const id = setInterval(() => setRelogio(Date.now()), PASSO_DO_RELOGIO_MS);
    return () => clearInterval(id);
  }, [temPrazo]);

  return { pending, nowMs };
}

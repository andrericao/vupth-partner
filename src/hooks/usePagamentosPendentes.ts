import { useQuery } from "@tanstack/react-query";
import { getApiErrorMessage } from "@lib/api";
import { obterPagamentosPendentes, type PagamentoPendente } from "@lib/pagamento";

/**
 * pagamento-pix (adendo 1a0616c): os pagamentos pendentes do profissional.
 * A mesma queryKey no rodape (dot da aba Relatorios) e na tela: o cache e um so.
 * O WS pessoal (PAYMENT_*) invalida; o refetch de 60s e o fallback.
 */
export function usePagamentosPendentes(ativo: boolean): {
  aguardando: number;
  itens: PagamentoPendente[];
  /** Falso enquanto nada foi lido: lista vazia ainda nao quer dizer "nenhum". */
  lido: boolean;
  erro: string | null;
} {
  const { data, error } = useQuery({
    queryKey: ["pending-payments"],
    queryFn: obterPagamentosPendentes,
    enabled: ativo,
    refetchInterval: 60_000,
  });
  return {
    aguardando: data?.awaiting_count ?? 0,
    itens: data?.items ?? [],
    lido: !!data,
    erro: error && !data ? getApiErrorMessage(error, "Não foi possível carregar os pagamentos pendentes.") : null,
  };
}

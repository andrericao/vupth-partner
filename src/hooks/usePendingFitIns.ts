import { useQuery } from "@tanstack/react-query";
import { useProfessionalStore } from "@store/professional.store";
import { CHAVE_DO_ENCAIXE, useRecurso } from "@lib/recursos";
import { encaixesEsperandoOCliente, encaixesParaResponder, listarEncaixes, type PedidoDeEncaixe } from "@lib/fitIn";

/**
 * aceitar-encaixe (DEC-136 a 141): os encaixes novos. Mesma queryKey no menu,
 * na Fila e na tela de Solicitacoes: o cache e um so. O push FIT_IN_REQUESTED
 * avisa; o refetch de 30s e o fallback. So conta o que espera a resposta do
 * profissional (a contraproposta dele espera o cliente, nao vira badge).
 * PAR-8 (DEC-190): liga pela chave "encaixe" do Recursos (GET /features/me); desligada, nao
 * consulta e devolve vazio.
 */
export function usePendingFitIns(forcar?: boolean): {
  ligado: boolean;
  count: number;
  todos: PedidoDeEncaixe[];
  paraResponder: PedidoDeEncaixe[];
  esperandoOCliente: PedidoDeEncaixe[];
  refetch: () => Promise<unknown>;
  isFetching: boolean;
  /** A lista nao veio: nao afirmar que nao ha pedido. */
  falhou: boolean;
  carregando: boolean;
} {
  const chave = useRecurso(CHAVE_DO_ENCAIXE);
  const ligado = forcar ?? chave;
  const professional = useProfessionalStore((s) => s.professional);
  const profId = professional?.id;
  const { data, refetch, isFetching, isError, isLoading } = useQuery({
    queryKey: ["fit-in-requests", profId],
    queryFn: listarEncaixes,
    enabled: ligado && !!profId && !!professional?.establishment_id,
    refetchInterval: 30000,
  });
  const paraResponder = ligado ? encaixesParaResponder(data) : [];
  return {
    ligado,
    count: paraResponder.length,
    todos: ligado ? (data ?? []) : [],
    paraResponder,
    esperandoOCliente: ligado ? encaixesEsperandoOCliente(data) : [],
    refetch,
    isFetching,
    falhou: isError && !data,
    carregando: isLoading,
  };
}

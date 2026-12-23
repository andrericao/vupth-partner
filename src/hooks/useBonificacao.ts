import { useQuery } from "@tanstack/react-query";
import { buscarBonificacao } from "@lib/minhaBonificacao";
import { CHAVE_SALDO } from "@lib/saldo";
import { useAuthStore } from "@store/auth.store";

/** Sob a chave do Saldo: o puxar-para-atualizar do Relatorios renova os dois juntos. */
export function useBonificacao() {
  const profissional = useAuthStore((s) => !!s.user?.roles?.includes("PROFESSIONAL"));
  return useQuery({
    queryKey: [CHAVE_SALDO, "bonificacao", profissional],
    queryFn: () => buscarBonificacao(profissional),
    staleTime: 60_000,
    retry: false,
  });
}

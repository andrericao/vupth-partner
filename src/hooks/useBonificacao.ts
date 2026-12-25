import { useQuery } from "@tanstack/react-query";
import { useHojeDaLoja } from "@hooks/useHojeDaLoja";
import { buscarBonificacao } from "@lib/minhaBonificacao";
import { CHAVE_SALDO } from "@lib/saldo";
import { useAuthStore } from "@store/auth.store";
import { useReceitaStore } from "@store/receita.store";

/** Sob a chave do Saldo: o puxar-para-atualizar do Relatorios renova os dois juntos. */
export function useBonificacao() {
  const profissional = useAuthStore((s) => !!s.user?.roles?.includes("PROFESSIONAL"));
  const periodo = useReceitaStore((s) => s.periodo);
  const hoje = useHojeDaLoja(profissional ? "profissional" : "dono");
  return useQuery({
    queryKey: [CHAVE_SALDO, "bonificacao", profissional, periodo],
    queryFn: () => buscarBonificacao(profissional, periodo, hoje()),
    staleTime: 60_000,
    retry: false,
  });
}

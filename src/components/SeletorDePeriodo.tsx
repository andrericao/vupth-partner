import { AbasDoDinheiro } from "@components/ResumoDoDinheiro";
import { PERIODOS } from "@lib/saldo";
import { useReceitaStore } from "@store/receita.store";

const OPCOES = PERIODOS.map((p) => [p.valor, p.texto] as const);

/** Hoje, 7, 30 e 60 dias, sempre à vista (DEC-478). Trocar aqui troca em todas as telas da receita. */
export function SeletorDePeriodo() {
  const periodo = useReceitaStore((s) => s.periodo);
  const trocar = useReceitaStore((s) => s.trocar);
  return <AbasDoDinheiro prefixo="periodo" abas={OPCOES} ativa={periodo} onMudar={trocar} />;
}

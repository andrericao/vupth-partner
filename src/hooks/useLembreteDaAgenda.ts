import { useEffect } from "react";
import { router } from "expo-router";
import {
  avisoDoLembrete,
  buscarLembrete,
  esconderLembreteDaSemana,
  primeiraAberturaDoDia,
} from "@lib/agendaLiberada";
import { confirmar, escolherOpcao } from "@lib/confirmar";

type Deps = {
  primeira?: typeof primeiraAberturaDoDia;
  buscar?: typeof buscarLembrete;
  esconder?: typeof esconderLembreteDaSemana;
  ir?: (rota: string) => void;
};

/**
 * agenda-liberada-e-solicitacao (DEC-302): na primeira abertura do dia, o aviso
 * dos pedidos que vencem nos proximos 3 dias (leva as Solicitacoes) ou, sem
 * eles, o lembrete de liberar a semana que vem, com "Não ver mais".
 */
export function useLembreteDaAgenda(ativo: boolean, deps: Deps = {}) {
  const { primeira = primeiraAberturaDoDia, buscar = buscarLembrete, esconder = esconderLembreteDaSemana } = deps;
  const ir = deps.ir ?? ((rota: string) => router.push(rota as any));

  useEffect(() => {
    if (!ativo) return;
    (async () => {
      if (!(await primeira())) return;
      const aviso = avisoDoLembrete(await buscar());
      if (!aviso) return;
      if (aviso.tipo === "pendentes") {
        const ver = await confirmar({ titulo: aviso.titulo, mensagem: aviso.mensagem, confirmar: "Ver", cancelar: "Depois" });
        if (ver) ir("/(professional)/cut-requests");
        return;
      }
      const escolha = await escolherOpcao({
        titulo: aviso.titulo,
        mensagem: aviso.mensagem,
        opcoes: [
          { texto: "Não ver mais", valor: "esconder" as const },
          { texto: "Liberar agenda", valor: "liberar" as const },
        ],
      });
      if (escolha === "liberar") ir("/(professional)/agenda");
      if (escolha === "esconder") await esconder(true);
    })().catch(() => {});
    // so ao entrar logado como profissional
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo]);
}

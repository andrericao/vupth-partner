import { buscarHojeDaLoja } from "@lib/abrirHoje";
import { confirmar } from "@lib/confirmar";

// O botão do dono: "Abrir estabelecimento" (dono-define-o-dia, DEC-487).
//
// Regra de 26/09: a loja só abre com alguém trabalhando, e quem decide é o servidor
// (ESTABLISHMENT_NOBODY_WORKING). O aviso de 07/09 ("A loja abre sem quem atenda") prometia o
// contrário e saiu; o app também não adivinha mais pela lista da fila, que pode estar velha.

/** A recusa do servidor por não haver ninguém trabalhando. */
export const NINGUEM_TRABALHANDO = {
  titulo: "Ninguém trabalhando",
  mensagem: "A loja abre quando um profissional começar.",
};

/** Depois de o dono definir o horário do dia fechado. */
export function avisoDoDiaDefinido(aberta: boolean): { titulo: string; mensagem: string } {
  return {
    titulo: "Horário de hoje definido",
    mensagem: aberta ? "A loja está aberta." : NINGUEM_TRABALHANDO.mensagem,
  };
}

/**
 * Antes de abrir. `seguir`: hoje é dia normal; `definir`: dia fechado, e o dono quer dar o horário de
 * hoje; `parar`: "Agora não". Sem resposta (rota fora do ar, rede), segue: o servidor decide.
 */
export async function antesDeAbrirALoja(
  id: string,
  { buscar = buscarHojeDaLoja, perguntar = confirmar }: { buscar?: typeof buscarHojeDaLoja; perguntar?: typeof confirmar } = {}
): Promise<"seguir" | "definir" | "parar"> {
  const hoje = await buscar(id).catch(() => null);
  if (!hoje?.fechado) return "seguir";
  const definir = await perguntar({
    titulo: "Hoje é dia fechado",
    mensagem: "Defina o horário de hoje. A loja abre quando um profissional começar.",
    confirmar: "Definir horário",
    cancelar: "Agora não",
    tipo: "atencao",
  });
  return definir ? "definir" : "parar";
}

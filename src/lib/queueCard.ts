// Card enxuto da fila (2026-07-14): o menu ⋮ segue a POSICAO, nao o status.
// - 1o da vez: "Iniciar" (botao) + ⋮ [Nao chegou (atrasa), Remover]
// - demais:    ⋮ [Adiantar, Promover, Remover]
// "Atrasado" e so um selo no card; nao muda o menu. Sem escalonamento:
// atrasar e ilimitado e Remover nao exige LATE antes. tirar-nao-compareceu (Andre,
// 24/10): o profissional tem so "Nao chegou"; o "Nao compareceu" saiu do app.
// "Adiantar" inicia o atendimento na hora (/start); "Promover" (S4, backend
// 2026-07-18) so reordena ao 1o lugar SEM iniciar (/promote).

export type QueueAction =
  | "iniciar"
  | "adiantar"
  | "promover"
  | "nao-chegou"
  | "remover"
  | "finalizar"
  | "pausar"
  | "retomar";

/**
 * Acoes do menu do card, por POSICAO.
 *
 * "Iniciar" aparece p/ o 1o desde 2026-08-11 (pedido do Andre) — **redundante
 * com o botao do rodape de proposito**: quem abre o menu do proximo espera
 * poder inicia-lo dali, em vez de fechar o menu e procurar o botao. Para os
 * demais ele continua FORA: a regra atende-primeiro nao admite iniciar do meio
 * da fila (p/ isso existe "Adiantar", que troca a posicao antes de iniciar).
 */
export function queueMenuActions(
  isFirst: boolean,
  status?: string | null,
  revisando = false
): QueueAction[] {
  // 🔴 O menu foi desenhado por POSICAO, e por isso nunca contemplou quem JA
  // ESTA SENDO ATENDIDO: as cinco acoes originais sao todas sobre quem espera.
  // Quem esta na cadeira nao tinha entrada nenhuma aqui — e era exatamente por
  // este menu que o Andre tentava finalizar (09/09). Nenhum diagnostico de dado
  // acharia isso: o botao nunca existiu para ser mostrado.
  // Agindo (DEC-572): pausar e a segunda demao, e ela tem botao proprio no cartao.
  if (status === "PROCESSING") return ["finalizar", "remover"];
  if (status === "IN_PROGRESS" || status === "PAUSED") {
    // Uma revisao nao pausa (DEC-542): para parar no meio, ele deixa agir de novo.
    if (revisando) return ["finalizar", "remover"];
    return ["finalizar", status === "PAUSED" ? "retomar" : "pausar", "remover"];
  }

  return isFirst ? ["iniciar", "nao-chegou", "remover"] : ["adiantar", "promover", "remover"];
}

export const QUEUE_ACTION_LABEL: Record<QueueAction, string> = {
  iniciar: "Iniciar atendimento",
  adiantar: "Adiantar",
  promover: "Promover ao topo",
  "nao-chegou": "Não chegou",
  remover: "Remover",
  finalizar: "Finalizar atendimento",
  pausar: "Pausar atendimento",
  retomar: "Retomar atendimento",
};

/** Resumo dos servicos para o card (ex.: "Corte + Barba"). */
export function formatServices(services: { customName: string }[]): string {
  return services.map((s) => s.customName).join(" + ");
}

/**
 * O que acontece ao marcar "Nao chegou" — regra do backend de 26/09
 * (e328629): atraso 1 e 2 trocam de lugar com o proximo; no 3o o cliente leva
 * multa e sai da fila (24/10, /no-show). O valor nao aparece: a multa e do app (DEC-83).
 * Texto do Andre (DEC-500): a troca de lugar so e dita quando ha alguem depois.
 * Sozinho na fila, ele continua na vez. O servidor diz se este toque conta e se
 * e o 3o; sem os campos (servidor antigo), vale o texto que serve para todos.
 * A multa mora no "Saiba mais" (artigo de atrasos). O nome fica no titulo.
 */
export function mensagemDoAtraso(
  temAlguemDepois: boolean,
  proximo?: { next_counts?: boolean | null; next_removes_from_queue?: boolean | null } | null
): string {
  if (proximo?.next_removes_from_queue === true) {
    return temAlguemDepois ? "É o 3º atraso: ele sai da fila." : "É o 3º atraso: ele sai da fila e surge uma vaga.";
  }
  if (proximo?.next_counts === false) {
    return temAlguemDepois ? "Troca de lugar com o próximo, sem contar atraso." : "Não conta atraso, e ele continua na vez.";
  }
  return temAlguemDepois
    ? "Troca de lugar com o próximo. No 3º atraso, sai da fila."
    : "Conta um atraso, e ele continua na vez. No 3º, sai da fila.";
}

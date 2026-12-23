// agenda-liberada-e-solicitacao (DEC-302, contrato do Backend de 09/12).
// Liberar a agenda e separado de abrir a loja; sem o limite de 1 mes. Em dia
// nao liberado chegam solicitacoes: aceitar uma libera o dia e, antes, o app
// mostra quem entra junto, com a opcao de recusar alguem.
import { medir } from "@lib/medicao";
import { api } from "@lib/api";
import { gravarItem, lerItem } from "@lib/armazenamentoOpcional";
import { isoDate } from "@lib/time";
import type { CutRequestResponse } from "@lib/types";
import type { Mes } from "@lib/mesDaAgenda";

/** Ate onde o calendario deixa liberar (o Backend aceita ate 366 dias). */
export const DIAS_PARA_LIBERAR = 365;

/** De hoje ao fim da janela de liberar. */
export function janelaDeLiberar(hoje: Date): { from: string; to: string } {
  const fim = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + DIAS_PARA_LIBERAR);
  return { from: isoDate(hoje), to: isoDate(fim) };
}

/** Os dias de um mes que ainda contam: do maior entre o dia 1 e hoje ate o ultimo dia. */
export function janelaDoMes({ ano, mes }: Mes, hoje: Date): { from: string; to: string } {
  const primeiro = isoDate(new Date(ano, mes, 1));
  const hojeIso = isoDate(hoje);
  return { from: primeiro < hojeIso ? hojeIso : primeiro, to: isoDate(new Date(ano, mes + 1, 0)) };
}

/** GET .../accept-preview: quem entra ao aceitar, o proprio pedido primeiro. */
export async function buscarPreviaDoAceite(id: string): Promise<CutRequestResponse[]> {
  const { data } = await api.get(`/attendances/cut-requests/${id}/accept-preview`);
  return Array.isArray(data) ? data : (data?.items ?? []);
}

/** PATCH .../accept; com recusas, o corpo {"refuse_ids": [...]}. */
export async function aceitarComRecusas(id: string, recusar: string[]): Promise<void> {
  if (recusar.length === 0) await api.patch(`/attendances/cut-requests/${id}/accept`);
  else await api.patch(`/attendances/cut-requests/${id}/accept`, { refuse_ids: recusar });
  void medir("respondeu_solicitacao", { resposta: "aceitou" });
}

export type LembreteDaAgenda = {
  pendentesEmBreve: number;
  semanaQueVem: boolean;
  inicioDaSemana: string | null;
  escondido: boolean;
};

export async function buscarLembrete(): Promise<LembreteDaAgenda> {
  const { data } = await api.get("/professional/me/agenda-reminder");
  return {
    pendentesEmBreve: Number(data?.pending_soon) || 0,
    semanaQueVem: !!data?.next_week_reminder,
    inicioDaSemana: data?.next_week_start ?? null,
    escondido: !!data?.next_week_reminder_hidden,
  };
}

export async function esconderLembreteDaSemana(escondido: boolean): Promise<void> {
  await api.put("/professional/me/agenda-reminder/next-week", { hidden: escondido });
}

export type AvisoDaAgenda =
  | { tipo: "pendentes"; titulo: string; mensagem: string }
  | { tipo: "semana"; titulo: string; mensagem: string }
  | null;

/** O aviso do dia: os pedidos que vencem logo passam na frente do lembrete da semana. */
export function avisoDoLembrete(l: LembreteDaAgenda): AvisoDaAgenda {
  if (l.pendentesEmBreve > 0) {
    const n = l.pendentesEmBreve;
    return {
      tipo: "pendentes",
      titulo: "Solicitações para os próximos dias",
      mensagem: `Você tem ${n} ${n === 1 ? "solicitação" : "solicitações"} para os próximos 3 dias. Responda antes que vençam.`,
    };
  }
  if (l.semanaQueVem && !l.escondido) {
    const dia = l.inicioDaSemana ? ` de ${l.inicioDaSemana.slice(8, 10)}/${l.inicioDaSemana.slice(5, 7)}` : "";
    return {
      tipo: "semana",
      titulo: "Agenda da semana que vem",
      mensagem: `Libere a sua agenda da semana${dia} para os clientes agendarem direto.`,
    };
  }
  return null;
}

const CHAVE = "agenda.lembrete.dia";

/** Primeira abertura do dia? Grava o dia de hoje. Sem armazem, sempre sim. */
export async function primeiraAberturaDoDia(hoje: Date = new Date()): Promise<boolean> {
  const dia = isoDate(hoje);
  if ((await lerItem(CHAVE)) === dia) return false;
  await gravarItem(CHAVE, dia);
  return true;
}

/** "Ana às 14:00" — o horario do pedido; sem horario, so o nome. */
export function quemEHora(req: Pick<CutRequestResponse, "client_name" | "desired_time">): string {
  const nome = req.client_name?.trim() || "Cliente";
  const d = req.desired_time ? new Date(req.desired_time) : null;
  if (!d || Number.isNaN(d.getTime())) return nome;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${nome} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export type PerguntasDoAceite = {
  escolher: (t: {
    titulo: string;
    mensagem: string;
    opcoes: { texto: string; valor: "escolher" | "todos" }[];
  }) => Promise<"escolher" | "todos" | null>;
  confirmar: (t: { titulo: string; mensagem: string; confirmar: string; cancelar: string }) => Promise<boolean>;
};

/**
 * Antes de aceitar o pedido que libera o dia: mostra quem entra junto e deixa
 * recusar alguem. Devolve os ids a recusar ([] = todos entram) ou null se a
 * pessoa voltou sem decidir.
 */
export async function perguntarQuemEntra(
  id: string,
  previa: CutRequestResponse[],
  perguntas: PerguntasDoAceite
): Promise<string[] | null> {
  const outros = previa.filter((r) => r.id !== id);
  if (outros.length === 0) return [];
  const lista = outros.map((r) => `• ${quemEHora(r)}`).join("\n");
  const escolha = await perguntas.escolher({
    titulo: "Entram juntos",
    mensagem: `Ao aceitar, o dia é liberado e entram também:\n${lista}`,
    opcoes: [
      { texto: "Escolher quem entra", valor: "escolher" },
      { texto: "Aceitar todos", valor: "todos" },
    ],
  });
  if (escolha === null) return null;
  if (escolha === "todos") return [];
  const recusar: string[] = [];
  for (const r of outros) {
    const entra = await perguntas.confirmar({
      titulo: cutRequestNome(r),
      mensagem: `${quemEHora(r)}. Entra também?`,
      confirmar: "Entra",
      cancelar: "Recusar",
    });
    if (!entra) recusar.push(r.id);
  }
  return recusar;
}

function cutRequestNome(r: Pick<CutRequestResponse, "client_name">): string {
  return r.client_name?.trim() || "Cliente";
}

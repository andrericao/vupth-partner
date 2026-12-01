import { api } from "@lib/api";
import { formatarReais } from "@lib/dinheiro";

// link-de-indicacao (Andre 15/10, DEC-70; contrato do Backend 3fdcec1): o
// profissional ou o dono compartilha o proprio link e ve quantos clientes
// chegaram por ele. O codigo nasce no primeiro pedido e nao muda.
// a-receber-da-indicacao (Backend e5dc2e8, fatia 2): quantos concluiram o
// corte e o valor a receber; Backend antigo nao manda, e a linha some.

// compartilhe-e-ganhe-no-partner (Backend fcd4fd3, DEC-113): o profissional ou o
// dono entra na campanha de link por adesao (POST /campaigns/{id}/join); cada
// campanha tem o link dele (?c=) e o ganho nasce travado ate o Andre liberar.
export type LinkDaCampanha = {
  campaign_id: string;
  name: string;
  link: string;
  ends_at?: string | null;
  referred?: number | null;
  credited?: number | null;
  // premio-nao-aparece-no-app (conta do Fabiano, 08/11): o /referrals/me do staging manda os
  // numeros de cada campanha com estes nomes; o app so lia referred/credited e mostrava 0.
  referred_clients?: number | null;
  credited_clients?: number | null;
  // dinheiro-por-campanha (Andre 13/11; contrato do Backend 1bd9c8d): cada campanha traz o seu
  // dinheiro e se ainda esta no ar. Encerrada (running=false) continua na lista, sem compartilhar.
  // Backend antigo nao manda nenhum dos quatro.
  running?: boolean | null;
  to_receive?: number | string | null;
  pending_release?: number | string | null;
  received?: number | string | null;
};

export type MeuLink = {
  code: string;
  link: string;
  referred_clients: number;
  credited_clients?: number | null;
  to_receive?: number | string | null;
  campaigns?: LinkDaCampanha[] | null;
  pending_release?: number | string | null;
  /** campanhas-abas-no-topo (Backend, 14/11): com ?page/size, a pagina das encerradas. */
  past?: PaginaDasPassadas | null;
};

export type PaginaDasPassadas = {
  page: number;
  size: number;
  /** Quantas encerradas existem ao todo (nao so as desta pagina). */
  total: number;
  total_pages: number;
  has_next: boolean;
};

/** Encerradas por pagina na aba Passadas (o Backend: padrao 20, maximo 100). */
export const PASSADAS_POR_PAGINA = 20;

/** Entra na campanha de link (POST /campaigns/{id}/join). */
export async function participarDaCampanha(id: string): Promise<void> {
  await api.post(`/campaigns/${id}/join`);
}

const RECUSA_DA_ADESAO: Record<string, string> = {
  CAMPAIGN_NOT_FOUND: "Campanha não encontrada.",
  CAMPAIGN_NOT_AVAILABLE: "Esta campanha não está valendo agora.",
  CAMPAIGN_ALREADY_REDEEMED: "Você já participa desta campanha.",
  CAMPAIGN_NOT_FOR_YOU: "Esta campanha não é para o seu perfil.",
};

/** A recusa da adesao em uma frase curta. */
export function mensagemDaAdesao(erro: any): string {
  const codigo = erro?.response?.data?.code;
  if (typeof codigo === "string" && RECUSA_DA_ADESAO[codigo]) return RECUSA_DA_ADESAO[codigo];
  return "Não foi possível participar agora.";
}

/** "R$ 5,00 a liberar"; sem ganho travado (ou campo ausente), null. */
export function aLiberar(meu: Pick<MeuLink, "pending_release">): string | null {
  const v = Number(meu.pending_release);
  if (!Number.isFinite(v) || v <= 0) return null;
  return `${formatarReais(v)} a liberar pelo VUPTH`;
}

/** O Backend ja manda o dinheiro de cada campanha (1bd9c8d)? Basta um dos campos novos. */
export function temDinheiroPorCampanha(campanhas: LinkDaCampanha[] | null | undefined): boolean {
  return (campanhas ?? []).some(
    (c) =>
      typeof c.running === "boolean" ||
      (c.to_receive ?? null) !== null ||
      (c.pending_release ?? null) !== null ||
      (c.received ?? null) !== null
  );
}

/**
 * O dinheiro de UMA campanha, so o que e maior que zero, na ordem em que acontece:
 * "R$ 5,00 a liberar pelo VUPTH", "R$ 5,00 a receber", "R$ 10,00 recebido".
 */
export function dinheiroDaCampanha(c: Pick<LinkDaCampanha, "to_receive" | "pending_release" | "received">): string[] {
  const positivo = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const liberar = positivo(c.pending_release);
  const receber = positivo(c.to_receive);
  const recebido = positivo(c.received);
  return [
    liberar !== null ? `${formatarReais(liberar)} a liberar pelo VUPTH` : null,
    receber !== null ? `${formatarReais(receber)} a receber` : null,
    recebido !== null ? `${formatarReais(recebido)} recebido` : null,
  ].filter((x): x is string => x !== null);
}

/** "2 chegaram · 1 concluiu o corte". */
type Numeros = Pick<LinkDaCampanha, "referred" | "credited" | "referred_clients" | "credited_clients">;

/** Quantos chegaram e quantos concluiram o corte nesta campanha, com qualquer um dos dois nomes. */
export function numerosDaCampanha(c: Numeros): { chegaram: number; concluiram: number } {
  return { chegaram: c.referred ?? c.referred_clients ?? 0, concluiram: c.credited ?? c.credited_clients ?? 0 };
}

export function andamentoDaCampanha(c: Numeros): string {
  const { chegaram, concluiram } = numerosDaCampanha(c);
  const a = chegaram === 1 ? "1 chegou" : `${chegaram} chegaram`;
  const b = concluiram === 1 ? "1 concluiu o atendimento" : `${concluiram} concluíram o atendimento`;
  return `${a} · ${b}`;
}

/**
 * O link de quem indica (GET /referrals/me). Com `pagina`, as encerradas vem uma pagina por vez
 * (as no ar, sempre todas) e `past` diz se ha mais (campanhas-abas-no-topo).
 */
export async function meuLinkDeIndicacao(pagina?: number): Promise<MeuLink> {
  const { data } =
    pagina === undefined
      ? await api.get<MeuLink>("/referrals/me")
      : await api.get<MeuLink>("/referrals/me", { params: { page: pagina, size: PASSADAS_POR_PAGINA } });
  return data;
}

/** "Nenhum cliente ainda", "1 cliente chegou", "3 clientes chegaram". */
export function clientesQueChegaram(n: number): string {
  if (!n || n < 1) return "Nenhum cliente chegou pelo seu link ainda.";
  if (n === 1) return "1 cliente chegou pelo seu link.";
  return `${n} clientes chegaram pelo seu link.`;
}

/** "2 concluíram o corte · R$ 10,00 a receber"; sem os campos, null. */
export function aReceber(meu: Pick<MeuLink, "credited_clients" | "to_receive">): string | null {
  const n = meu.credited_clients;
  if (n === undefined || n === null) return null;
  const valor = Number(meu.to_receive ?? 0);
  const reais = formatarReais(Number.isFinite(valor) ? valor : 0);
  const quem = n === 1 ? "1 concluiu o atendimento" : `${n} concluíram o atendimento`;
  return `${quem} · ${reais} a receber`;
}

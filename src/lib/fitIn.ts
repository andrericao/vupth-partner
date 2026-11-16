import { api } from "@lib/api";

// aceitar-encaixe (DEC-136 a 141; Backend 580596e): o cliente pede para ser
// encaixado na fila do dia pagando um adicional. O profissional aceita, recusa
// ou contrapoe o valor. Sigilo total (DEC-141): a resposta nao traz o nome do
// cliente, so quantos ficam na frente, o horario e o adicional.

export type StatusDoEncaixe = "PENDING" | "COUNTERED" | "ACCEPTED" | "DECLINED" | "CANCELLED" | "EXPIRED";

export type PedidoDeEncaixe = {
  id: string;
  status: StatusDoEncaixe;
  aheadCount: number;
  desiredTime: string;
  currentExtra: number;
  lastOfferBy: string | null;
  attendanceId: string | null;
  createdAt: string;
  /** Quanto fica com o profissional e com o app (metade cada, DEC-140); null se o Backend nao mandou. */
  professionalShare: number | null;
  appShare: number | null;
  /**
   * PAR-8 (mockup tela 2 e 4): o nome do cliente e o servico. O contrato de hoje nao traz
   * (pedido ao Backend em Solicitadas); sem eles a tela usa "Um cliente" e esconde o servico.
   */
  clientName: string | null;
  serviceName: string | null;
  /** BAK-14: a soma dos servicos ("Corte (30 min)"); null se o Backend nao mandou. */
  durationMinutes: number | null;
};

export type ApoioDoEncaixe = {
  aheadNow: number;
  behindNow: number;
  durationMinutes: number;
  sliceMinutesPerClient: number;
  absorbedUnnoticed: boolean;
  estimatedFinish: string | null;
  closesAt: string | null;
  passesClosing: boolean;
  /** BAK-14: o fim da fila sem o encaixe ("18h40 → 19h10"). */
  finishBefore: string | null;
  /** BAK-14: o 1o cliente atras do encaixe, com o inicio previsto antes e depois; null se ninguem fica atras. */
  mostAffected: { name: string | null; before: string; after: string } | null;
};

function doPedido(d: any): PedidoDeEncaixe {
  return {
    id: d.id,
    status: d.status,
    aheadCount: d.ahead_count ?? 0,
    desiredTime: d.desired_time,
    currentExtra: Number(d.current_extra ?? 0),
    lastOfferBy: d.last_offer_by ?? null,
    attendanceId: d.attendance_id ?? null,
    createdAt: d.created_at,
    professionalShare: d.professional_share == null ? null : Number(d.professional_share),
    appShare: d.app_share == null ? null : Number(d.app_share),
    clientName: d.client_name ?? null,
    serviceName: d.service_name ?? null,
    durationMinutes: d.duration_minutes == null ? null : Number(d.duration_minutes),
  };
}

export async function listarEncaixes(): Promise<PedidoDeEncaixe[]> {
  const { data } = await api.get("/attendances/fit-in-requests");
  return (Array.isArray(data) ? data : []).map(doPedido);
}

export async function aceitarEncaixe(id: string): Promise<PedidoDeEncaixe> {
  const { data } = await api.put(`/attendances/fit-in-requests/${id}/accept`);
  return doPedido(data);
}

export async function recusarEncaixe(id: string): Promise<PedidoDeEncaixe> {
  const { data } = await api.put(`/attendances/fit-in-requests/${id}/decline`);
  return doPedido(data);
}

export async function contraporEncaixe(id: string, extra: number): Promise<PedidoDeEncaixe> {
  const { data } = await api.put(`/attendances/fit-in-requests/${id}/counter`, { extra });
  return doPedido(data);
}

function doAfetado(a: any): ApoioDoEncaixe["mostAffected"] {
  if (!a || !a.before || !a.after) return null;
  return { name: a.name ?? null, before: a.before, after: a.after };
}

/** "Corte" + 30 -> "Corte (30 min)"; sem duracao, so o nome. */
export function servicoComDuracao(p: Pick<PedidoDeEncaixe, "serviceName" | "durationMinutes">): string | null {
  if (!p.serviceName) return null;
  return p.durationMinutes ? `${p.serviceName} (${p.durationMinutes} min)` : p.serviceName;
}

export async function apoioDoEncaixe(id: string): Promise<ApoioDoEncaixe> {
  const { data } = await api.get(`/attendances/fit-in-requests/${id}/support`);
  return {
    aheadNow: data.aheadNow ?? data.ahead_now ?? 0,
    behindNow: data.behindNow ?? data.behind_now ?? 0,
    durationMinutes: data.durationMinutes ?? data.duration_minutes ?? 0,
    sliceMinutesPerClient: data.sliceMinutesPerClient ?? data.slice_minutes_per_client ?? 0,
    absorbedUnnoticed: !!(data.absorbedUnnoticed ?? data.absorbed_unnoticed),
    estimatedFinish: data.estimatedFinish ?? data.estimated_finish ?? null,
    closesAt: data.closesAt ?? data.closes_at ?? null,
    passesClosing: !!(data.passesClosing ?? data.passes_closing),
    finishBefore: data.finishBefore ?? data.finish_before ?? null,
    mostAffected: doAfetado(data.mostAffected ?? data.most_affected),
  };
}

/**
 * Os que esperam resposta DO PROFISSIONAL: o pedido novo e a contraproposta DO CLIENTE
 * (FIT_IN_COUNTERED: "o pedido volta para Responder", mockup do encaixe, tela 4).
 */
export function encaixesParaResponder(lista: PedidoDeEncaixe[] | undefined): PedidoDeEncaixe[] {
  return (lista ?? []).filter(
    (p) => p.status === "PENDING" || (p.status === "COUNTERED" && p.lastOfferBy === "CLIENT")
  );
}

/** A contraproposta do profissional, esperando o cliente. */
export function encaixesEsperandoOCliente(lista: PedidoDeEncaixe[] | undefined): PedidoDeEncaixe[] {
  return (lista ?? []).filter((p) => p.status === "COUNTERED" && p.lastOfferBy !== "CLIENT");
}

/** Aceitos, recusados, cancelados ou vencidos: a secao "Encerrados" da lista. */
export function encaixesEncerrados(lista: PedidoDeEncaixe[] | undefined): PedidoDeEncaixe[] {
  return (lista ?? []).filter((p) => p.status !== "PENDING" && p.status !== "COUNTERED");
}

/** Um pedido pelo id (GET /attendances/fit-in-requests/{id}): a tela do pedido aberta pelo push. */
export async function buscarEncaixe(id: string): Promise<PedidoDeEncaixe> {
  const { data } = await api.get(`/attendances/fit-in-requests/${id}`);
  return doPedido(data);
}

/**
 * A divisao do adicional entre o profissional e o app (DEC-140: metade cada). Com a divisao do
 * Backend, usa a proporcao dela; sem, a metade. O resto (o centavo impar) fica com o app.
 */
export function divisaoDoAdicional(valor: number, pedido?: Pick<PedidoDeEncaixe, "professionalShare" | "currentExtra">): {
  voce: number;
  app: number;
} {
  const fracao =
    pedido?.professionalShare != null && pedido.currentExtra > 0 ? pedido.professionalShare / pedido.currentExtra : 0.5;
  // como o Backend (FitInRequestService): a parte do profissional arredonda para baixo
  const voce = Math.floor(Math.round(valor * fracao * 10000) / 100) / 100;
  return { voce, app: Math.round((valor - voce) * 100) / 100 };
}

/** Os atalhos da contraproposta (mockup tela 3): + R$ 5 e + R$ 10 sobre o pedido. */
export function atalhosDaContraproposta(pedido: Pick<PedidoDeEncaixe, "currentExtra">): number[] {
  return [pedido.currentExtra + 5, pedido.currentExtra + 10];
}

/** "12,50" ou "12.5" -> 12.5; vazio, zero ou negativo -> null. */
export function lerValor(texto: string): number | null {
  const n = Number(texto.trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** O que o apoio diz ao profissional, em frases curtas. */
export function frasesDoApoio(a: ApoioDoEncaixe): string[] {
  const frases: string[] = [];
  const n = a.aheadNow + a.behindNow;
  if (a.absorbedUnnoticed) {
    frases.push(`${n} ${n === 1 ? "cliente absorve" : "clientes absorvem"} o tempo sem perceber.`);
  } else {
    frases.push(`O encaixe adiciona ${a.sliceMinutesPerClient} min para cada um dos ${n} clientes.`);
  }
  if (a.passesClosing) {
    frases.push(`Passa do fechamento${a.closesAt ? ` (${a.closesAt.slice(0, 5)})` : ""}.`);
  }
  return frases;
}

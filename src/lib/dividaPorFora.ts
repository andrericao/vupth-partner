import { api } from "@lib/api";
import { formatarReais } from "@lib/dinheiro";

// divida-por-fora-no-partner (Backend 14eb406, DEC-109/115): cada corte recebido
// por fora do app (cartao, dinheiro, nota) deixa R$ 2,90 de dívida com o app. Com
// a flag do Painel desligada, `open_amount` vem 0 e o valor so e simulado (teste).
export type DividaPorFora = {
  real: boolean;
  open_amount: number;
  simulated_amount: number;
  limit: number;
  over_limit: boolean;
  pix_copy_paste?: string | null;
  holder_name?: string | null;
  items: {
    attendance_id: string;
    amount: number;
    origin?: string | null;
    status?: string | null;
    simulated?: boolean;
    created_at?: string | null;
    // detalhe-da-divida (Backend #168, DEC-347): o atendimento de cada linha.
    service_names?: string[] | null;
    client_name?: string | null;
    attendance_at?: string | null;
    paid_amount?: number | null;
    payment_method?: string | null;
    professional_share?: number | null;
    app_fee?: number | null;
    abated_at?: string | null;
    settled_at?: string | null;
  }[];
};

/** historico-de-dividas (DEC-348): o que nasceu, foi abatido e foi quitado no periodo. */
export type HistoricoDaDivida = {
  date_from: string;
  date_to: string;
  debt_amount: number;
  abated_amount: number;
  settled_amount: number;
  items: DividaPorFora["items"];
};

export const CHAVE_DIVIDA = ["professional-debt"] as const;

export async function buscarDivida(): Promise<DividaPorFora | null> {
  try {
    const { data } = await api.get<DividaPorFora>("/professional/me/debt");
    if (!data) return null;
    return {
      ...data,
      open_amount: Number(data.open_amount) || 0,
      simulated_amount: Number(data.simulated_amount) || 0,
      limit: Number(data.limit) || 25,
      over_limit: !!data.over_limit,
      items: Array.isArray(data.items) ? data.items : [],
    };
  } catch {
    return null;
  }
}

/**
 * DEC-348: o historico de dividas e abatimentos de um periodo (dia, semana, mes), com as
 * mesmas datas do Historico. Falhou: null (a secao some, o resto da tela segue).
 */
export async function buscarHistoricoDaDivida(
  dateFrom: string,
  dateTo: string
): Promise<HistoricoDaDivida | null> {
  try {
    const { data } = await api.get<HistoricoDaDivida>("/professional/me/debt/history", {
      params: { dateFrom, dateTo },
    });
    if (!data) return null;
    return {
      ...data,
      debt_amount: Number(data.debt_amount) || 0,
      abated_amount: Number(data.abated_amount) || 0,
      settled_amount: Number(data.settled_amount) || 0,
      items: Array.isArray(data.items) ? data.items : [],
    };
  } catch {
    return null;
  }
}

/** O que a faixa diz: null quando nao ha nada a mostrar. */
export function textoDaDivida(d: DividaPorFora | null | undefined) {
  if (!d) return null;
  if (d.open_amount > 0) {
    return {
      titulo: `Você deve ${formatarReais(d.open_amount)} ao app`,
      detalhe: d.over_limit
        ? `Passou de ${formatarReais(d.limit)}. Pague o Pix para seguir sem aviso.`
        : `Atendimentos recebidos por fora. Aviso a partir de ${formatarReais(d.limit)}.`,
      teste: false,
      pix: d.over_limit ? (d.pix_copy_paste ?? null) : null,
    };
  }
  if (d.simulated_amount > 0) {
    return {
      titulo: `${formatarReais(d.simulated_amount)} de dívida (teste)`,
      detalhe: "Ainda não vale: só mostra como será.",
      teste: true,
      pix: null,
    };
  }
  return null;
}

type ItemDaDivida = DividaPorFora["items"][number];

/** abatimento-na-divida (DEC-343): a linha negativa de um servico pago pelo Asaas. */
export function ehAbatimento(i: Pick<ItemDaDivida, "origin">): boolean {
  return (i.origin ?? "").toUpperCase() === "ABATEMENT";
}

/** Abatimento ainda nao pago (a cobranca do Asaas nao foi confirmada): nao conta no saldo. */
export function abatimentoAAbater(i: Pick<ItemDaDivida, "origin" | "status">): boolean {
  return ehAbatimento(i) && (i.status ?? "").toUpperCase() === "PENDING";
}

/**
 * As linhas que a lista mostra. O abatimento cancelado (cobranca cancelada,
 * estornada ou quitada a mao) some: nada foi abatido. O `open_amount` ja vem
 * com o abatimento descontado; o app nao soma nada.
 */
export function itensDaDivida(items: ItemDaDivida[] | null | undefined): ItemDaDivida[] {
  return (items ?? []).filter(
    (i) => !(ehAbatimento(i) && (i.status ?? "").toUpperCase() === "CANCELED")
  );
}

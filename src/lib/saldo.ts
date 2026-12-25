import { api } from "@lib/api";
import { formatarReais } from "@lib/dinheiro";
import type { LinhaDoDialogo } from "@store/dialogo.store";

// saldo-em-duas-abas (DEC-399; DEC-385/386/389/400/401/403/404; contrato BAK-13 saldo-com-filtro):
// aba Saldo = o que ja foi pago, com periodo e origem; aba Balanco (DEC-410, antes "Pendentes") = o
// que falta receber e pagar (de hoje, nao segue o periodo). GET /professional/me/balance e GET /professional/me/statement.

export type Origem = "SERVICE" | "BONUS";
export type Direcao = "IN" | "OUT";

export type Pendente = {
  type: "BONUS" | "COUPON_REFUND" | "DEBT" | "ATTENDANCE" | string;
  origin?: Origem | null;
  direction: Direcao;
  amount: number;
  status?: "LOCKED" | "TO_PAY" | "OPEN" | string | null;
  campaign_name?: string | null;
  /** So no ATTENDANCE (DEC-531): o cliente que deve. */
  client_first_name?: string | null;
  attendance_id?: string | null;
  created_at?: string | null;
  /** A quarta do pagamento (DEC-404); nulo no premio travado e na divida. */
  expected_on?: string | null;
};

export type Saldo = {
  date_from: string;
  date_to: string;
  origin?: Origem | null;
  /** O total do periodo na origem pedida. */
  balance: number;
  services: number;
  bonus: number;
  to_receive: number;
  to_pay: number;
  pending_count: number;
  /** DEC-479 (contrato de 24/12): prontos do servidor; ausentes em Backend antigo. */
  services_to_receive?: number | null;
  services_total?: number | null;
  net?: number | null;
  pending: Pendente[];
};

/** Uma parte do que o cliente pagou (DEC-410): de quem e, e quanto. A soma das partes e o pago. */
export type ParteDoAtendimento = {
  type: "SERVICE" | "APP_FEE" | "PENALTY" | "DEBT_ABATEMENT" | string;
  owner: "PROFESSIONAL" | "APP";
  amount: number;
};

export type LinhaDoExtrato = {
  date: string;
  origin: Origem;
  type: string;
  direction: Direcao;
  /** Sempre positivo; o sinal vem da direcao. */
  amount: number;
  title?: string | null;
  client_first_name?: string | null;
  campaign_name?: string | null;
  attendance_id?: string | null;
  // DEC-410, o detalhe ao tocar. Sem estes campos (Backend antigo), a linha nao abre.
  paid_outside?: boolean | null;
  paid_amount?: number | null;
  parts?: ParteDoAtendimento[] | null;
  /** DEC-479: as partes ja somadas; juntas dao o paid_amount. */
  professional_amount?: number | null;
  app_amount?: number | null;
  /** O motivo pronto para mostrar; so vem no SPLIT_CANCELED (DEC-415). */
  reason?: string | null;
};

export type Extrato = { page: number; size: number; total: number; items: LinhaDoExtrato[] };

// DEC-478: sempre dias corridos, com o de hoje dentro.
export type Periodo = "hoje" | "7dias" | "30dias" | "60dias";

export const PERIODO_PADRAO: Periodo = "30dias";

export const PERIODOS: { valor: Periodo; texto: string; dias: number }[] = [
  { valor: "hoje", texto: "Hoje", dias: 1 },
  { valor: "7dias", texto: "7 dias", dias: 7 },
  { valor: "30dias", texto: "30 dias", dias: 30 },
  { valor: "60dias", texto: "60 dias", dias: 60 },
];

export const ORIGENS: { valor: Origem | null; texto: string }[] = [
  { valor: null, texto: "Tudo" },
  { valor: "SERVICE", texto: "Serviços" },
  { valor: "BONUS", texto: "Bonificação" },
];

export const TAMANHO_DA_PAGINA = 20;

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** As datas do periodo (dias inclusos): "7dias" e hoje e os seis dias antes. */
export function datasDoPeriodo(periodo: Periodo, hoje: Date = new Date()): { dateFrom: string; dateTo: string } {
  const dias = PERIODOS.find((p) => p.valor === periodo)?.dias ?? 1;
  const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - (dias - 1));
  return { dateFrom: iso(inicio), dateTo: iso(hoje) };
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function params(periodo: Periodo, origem: Origem | null, hoje?: Date, extra: Record<string, unknown> = {}) {
  return { ...datasDoPeriodo(periodo, hoje), ...(origem ? { origin: origem } : {}), ...extra };
}

export const CHAVE_SALDO = "saldo-do-profissional";

export async function buscarSaldo(periodo: Periodo, origem: Origem | null, hoje?: Date): Promise<Saldo> {
  const { data } = await api.get("/professional/me/balance", { params: params(periodo, origem, hoje) });
  return {
    ...data,
    balance: num(data?.balance),
    services: num(data?.services),
    bonus: num(data?.bonus),
    to_receive: num(data?.to_receive),
    to_pay: num(data?.to_pay),
    pending_count: num(data?.pending_count),
    pending: (Array.isArray(data?.pending) ? data.pending : []).map((p: Pendente) => ({ ...p, amount: num(p.amount) })),
  };
}

export async function buscarExtrato(periodo: Periodo, origem: Origem | null, page = 0, hoje?: Date): Promise<Extrato> {
  const { data } = await api.get("/professional/me/statement", {
    params: params(periodo, origem, hoje, { page, size: TAMANHO_DA_PAGINA }),
  });
  const items = (Array.isArray(data?.items) ? data.items : []).map((l: LinhaDoExtrato) => ({ ...l, amount: num(l.amount) }));
  return { page: num(data?.page), size: num(data?.size) || TAMANHO_DA_PAGINA, total: num(data?.total), items };
}

/** "+ R$ 42,90" ou "− R$ 5,00". */
export function valorComSinal(direcao: Direcao, valor: number): string {
  return `${direcao === "OUT" ? "−" : "+"} ${formatarReais(Math.abs(valor))}`;
}

/** "17/12" de uma data ISO (dia ou dia e hora). */
export function diaEMes(data: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data ?? "");
  return m ? `${m[3]}/${m[2]}` : "";
}

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "quarta, 23/12" de "2026-12-23". */
export function diaDaSemanaEMes(data: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data ?? "");
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${DIAS[d.getDay()]}, ${m[3]}/${m[2]}`;
}

/** O titulo e a linha de baixo de cada linha do extrato (mockup do saldo, DEC-399). */
export function textoDaLinha(l: LinhaDoExtrato): { titulo: string; detalhe: string } {
  const dia = diaEMes(l.date);
  const campanha = l.campaign_name?.trim() || "Bonificação";
  switch (l.type) {
    case "CUT": {
      const titulo = [l.title?.trim() || "Serviço", l.client_first_name?.trim()].filter(Boolean).join(" · ");
      return { titulo, detalhe: `${dia} · ${l.paid_outside ? "pago por fora" : "serviço"}` };
    }
    case "SPLIT_CANCELED":
      // DEC-415: o Asaas desfez o repasse do corte; a linha e a saida do que tinha entrado.
      return { titulo: l.title?.trim() || "Serviço", detalhe: `${dia} · ${l.reason?.trim() || "cancelada pelo próprio Asaas"}` };
    case "COUPON_REFUND":
      return { titulo: "Reembolso do cupom", detalhe: `${dia} · serviço` };
    case "COUPON_REFUND_REVERSAL":
      return { titulo: "Estorno do reembolso do cupom", detalhe: `${dia} · serviço` };
    case "DEBT_ABATEMENT":
      return { titulo: "Abatimento de dívida", detalhe: dia };
    case "DEBT_SETTLED":
      return { titulo: "Acerto da dívida", detalhe: `${dia} · Pix` };
    case "BONUS":
      return { titulo: campanha, detalhe: `${dia} · bonificação paga` };
    case "BONUS_REVERSAL":
      return { titulo: campanha, detalhe: `${dia} · estorno da bonificação` };
    default:
      return { titulo: l.origin === "BONUS" ? campanha : "Serviço", detalhe: dia };
  }
}

const PARTES_DO_APP: Record<string, string> = {
  APP_FEE: "Taxa do app",
  PENALTY: "Multa do cliente (do app)",
  DEBT_ABATEMENT: "Abatimento da dívida",
};

/**
 * DEC-410: o detalhe de um atendimento do extrato. Pelo app, o que o cliente pagou, cada desconto e
 * o que o profissional recebeu; por fora, o recebido, a parte dele e a do app (que foi para a
 * divida). Sem gateway nada gera divida (DEC-411): sem parte do app, a linha dela nao aparece. Os
 * valores vem do servidor. Sem as partes: null (a linha nao abre).
 */
export function detalheDaLinha(l: LinhaDoExtrato): { titulo: string; mensagem: string; linhas: LinhaDoDialogo[] } | null {
  const partes = l.parts ?? [];
  if (l.type !== "CUT" || partes.length === 0 || l.paid_amount == null) return null;
  const { titulo } = textoDaLinha(l);
  const doApp = partes.filter((p) => p.owner === "APP");
  const soma = (ps: ParteDoAtendimento[]) => ps.reduce((n, p) => n + num(p.amount), 0);
  const pago = formatarReais(num(l.paid_amount));
  if (l.paid_outside) {
    const suaParte = l.professional_amount ?? soma(partes.filter((p) => p.owner !== "APP"));
    const parteDoApp = l.app_amount ?? soma(doApp);
    return {
      titulo,
      mensagem: `${diaEMes(l.date)} · pago por fora`,
      linhas: [
        { rotulo: "Recebido", valor: pago },
        { rotulo: "Sua parte", valor: formatarReais(suaParte) },
        ...(parteDoApp > 0 ? [{ rotulo: "Parte do app (foi para a dívida)", valor: formatarReais(parteDoApp) }] : []),
      ],
    };
  }
  return {
    titulo,
    mensagem: `${diaEMes(l.date)} · pago pelo app`,
    linhas: [
      { rotulo: "Cliente pagou", valor: pago },
      ...doApp.map((p) => ({ rotulo: PARTES_DO_APP[p.type] ?? "Parte do app", valor: valorComSinal("OUT", num(p.amount)) })),
      { rotulo: "Você recebeu", valor: formatarReais(l.amount) },
    ],
  };
}

/** O titulo e a linha de baixo de cada pendente (aba Balanco). */
export function textoDoPendente(p: Pendente): { titulo: string; detalhe: string } {
  if (p.type === "DEBT") return { titulo: "Dívida com o app", detalhe: "até R$ 5 abatidos por serviço" };
  const quando = p.expected_on ? ` · paga ${diaDaSemanaEMes(p.expected_on)}` : "";
  if (p.type === "COUPON_REFUND") return { titulo: "Reembolso do cupom", detalhe: `serviço${quando}` };
  // DEC-531: o "Não recebi". Quem deve e o cliente, nao o app: sem data de pagamento.
  if (p.type === "ATTENDANCE") return { titulo: p.client_first_name?.trim() || "Cliente", detalhe: "serviço · o cliente ainda não pagou" };
  // Tipo que o app nao conhece: pela origem, para um servico nao virar "Bonificação".
  if (p.type !== "BONUS" && p.origin === "SERVICE") return { titulo: "Serviço", detalhe: `serviço${quando}` };
  // DEC-386: sem "em analise": travado ou a pagar, e "a receber"; toda bonificacao traz a campanha.
  return { titulo: p.campaign_name?.trim() || "Bonificação", detalhe: `bonificação${quando}` };
}

/** DEC-477: o que falta receber de servico (reembolso do cupom e, na DEC-531, o que o cliente nao pagou); a divida e saida e fica no Balanco. */
export function servicosAReceber(pendentes: Pendente[]): { total: number; itens: Pendente[] } {
  const itens = pendentes.filter((p) => p.origin === "SERVICE" && p.direction === "IN");
  return { itens, total: itens.reduce((n, p) => n + Math.round(num(p.amount) * 100), 0) / 100 };
}

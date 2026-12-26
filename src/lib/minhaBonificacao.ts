import { api } from "@lib/api";
import { datasDoPeriodo, diaEMes, type Pendente, type Periodo } from "@lib/saldo";
import type { Campanha } from "@lib/campanhas";
import type { PremioDeIndicacao } from "@lib/premios";

// tela-de-bonificacao (DEC-472, mockup aprovado em 23/12): campanhas em cartoes, com o total de
// todas no topo. A fonte e uma so, os premios de quem chama (GET /referrals/me/credits, que vale
// para o profissional e para o dono): aberto, pago e a data de cada pagamento saem deles, e por isso
// a soma sempre fecha. O periodo vem de GET /campaigns/me; a data prevista, do balance (so o
// profissional) ou do `expected_on` do premio, quando o Backend mandar. Sem o dado, a linha some.

export type PremioDaBonificacao = PremioDeIndicacao & {
  paid_at?: string | null;
  /** A quarta do pagamento (DEC-404). Pedido ao Backend; hoje so existe no balance do profissional. */
  expected_on?: string | null;
  /** O periodo da campanha (BAK campos-da-bonificacao); sem os campos, vale o GET /campaigns/me. */
  campaign_starts_at?: string | null;
  campaign_ends_at?: string | null;
};

export type PagamentoDaCampanha = { dia: string; valor: number };

export type CampanhaDaBonificacao = {
  id: string;
  nome: string;
  aberto: number;
  pago: number;
  /** Quantos premios ainda esperam o VUPTH liberar. */
  juntando: number;
  /** Ha premio liberado, esperando o pagamento. */
  aReceber: boolean;
  /** "2026-12-30": a proxima data prevista; null sem o dado ou ja passada. */
  previsto: string | null;
  periodo: string | null;
  /** Do mais novo ao mais antigo. */
  pagamentos: PagamentoDaCampanha[];
  /** O pago no periodo pedido, pronto do servidor (DEC-479); sem ele, a soma dos pagamentos. */
  pagoNoPeriodo?: number;
  /** Aberto + tudo o que ja pagou, pronto do servidor; sem ele, a tela soma. */
  total?: number;
};

/** `recebido` e `total` vem prontos do servidor (DEC-479); sem eles, a tela soma. */
export type Bonificacao = { aReceber: number; recebido?: number; total?: number; campanhas: CampanhaDaBonificacao[] };

const FUSO = "America/Sao_Paulo";

/** O dia em Brasilia, "2026-12-16", de uma data e hora ISO. */
function diaIso(data: string | Date | null | undefined): string | null {
  if (!data) return null;
  const d = new Date(data);
  if (isNaN(d.getTime())) return null;
  // Partes, e nao toLocaleDateString("en-CA"): o Hermes nem sempre traz esse formato.
  const [dia, mes, ano] = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSO }).split("/");
  return `${ano}-${mes}-${dia}`;
}

const comAno = (iso: string) => iso.split("-").reverse().join("/");
const centavos = (v: unknown) => {
  const n = Math.round(Number(v) * 100);
  return Number.isFinite(n) ? n : 0;
};

/** "01/12/2026 a 28/02/2027", "Sem data para acabar" ou "Encerrada em 22/11/2026"; null sem a campanha. */
export function periodoDaCampanha(c: Pick<Campanha, "starts_at" | "ends_at"> | undefined, agora: Date = new Date()): string | null {
  if (!c) return null;
  const fim = diaIso(c.ends_at);
  if (!fim) return "Sem data para acabar";
  if (new Date(c.ends_at as string).getTime() < agora.getTime()) return `Encerrada em ${comAno(fim)}`;
  const inicio = diaIso(c.starts_at);
  return inicio ? `${comAno(inicio)} a ${comAno(fim)}` : `Até ${comAno(fim)}`;
}

/** O periodo que veio no premio; undefined enquanto o Backend nao manda os campos. */
function campanhaDoPremio(p: PremioDaBonificacao): Pick<Campanha, "starts_at" | "ends_at"> | undefined {
  if (p.campaign_starts_at === undefined && p.campaign_ends_at === undefined) return undefined;
  return { starts_at: p.campaign_starts_at, ends_at: p.campaign_ends_at };
}

/** Junta os premios por campanha. Premio de teste nao e dinheiro (BAK-9): fica fora. */
export function montarBonificacao(
  premios: PremioDaBonificacao[],
  campanhas: Campanha[] = [],
  pendentes: Pendente[] = [],
  agora: Date = new Date()
): Bonificacao {
  const hoje = diaIso(agora) as string;
  // A mesma pessoa pode ter premios de campanhas diferentes no mesmo atendimento: a chave leva o nome.
  const chave = (atendimento?: string | null, campanha?: string | null) => `${atendimento}|${campanha}`;
  const previstos = new Map(
    pendentes
      .filter((p) => p.type === "BONUS" && p.attendance_id && p.expected_on)
      .map((p) => [chave(p.attendance_id, p.campaign_name), p.expected_on as string])
  );
  const porCampanha = new Map<string, PremioDaBonificacao[]>();
  for (const p of premios) {
    if (p.test) continue;
    const id = p.campaign_id ?? p.campaign_name ?? "sem-campanha";
    porCampanha.set(id, [...(porCampanha.get(id) ?? []), p]);
  }

  let aberto = 0;
  const lista = [...porCampanha].map(([id, itens]): CampanhaDaBonificacao => {
    let pagoDaqui = 0;
    let abertoDaqui = 0;
    const porDia = new Map<string, number>();
    const datas: string[] = [];
    for (const p of itens) {
      const valor = centavos(p.amount);
      if (p.status === "PAID") {
        pagoDaqui += valor;
        const dia = diaIso(p.paid_at) ?? "";
        porDia.set(dia, (porDia.get(dia) ?? 0) + valor);
        continue;
      }
      abertoDaqui += valor;
      if (p.status !== "TO_PAY") continue;
      const prevista = p.expected_on ?? previstos.get(chave(p.attendance_id, p.campaign_name));
      if (prevista && prevista >= hoje) datas.push(prevista);
    }
    aberto += abertoDaqui;
    return {
      id,
      nome: itens[0].campaign_name?.trim() || "Bonificação",
      aberto: abertoDaqui / 100,
      pago: pagoDaqui / 100,
      juntando: itens.filter((p) => p.status === "LOCKED").length,
      aReceber: itens.some((p) => p.status !== "PAID" && p.status !== "LOCKED"),
      previsto: datas.sort()[0] ?? null,
      periodo: periodoDaCampanha(campanhaDoPremio(itens[0]) ?? campanhas.find((c) => c.id === id), agora),
      pagamentos: [...porDia]
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([dia, valor]) => ({ dia, valor: valor / 100 })),
    };
  });
  return { aReceber: aberto / 100, campanhas: lista };
}

/** O que a campanha pagou no periodo escolhido (DEC-478); o detalhe dela segue mostrando tudo. */
export function pagoNoPeriodo(c: CampanhaDaBonificacao, periodo: Periodo, hoje: Date = new Date()): number {
  if (c.pagoNoPeriodo != null) return c.pagoNoPeriodo;
  const { dateFrom } = datasDoPeriodo(periodo, hoje);
  return c.pagamentos.reduce((n, p) => (p.dia >= dateFrom ? n + centavos(p.valor) : n), 0) / 100;
}

/** O "Já recebido" do periodo, somando as campanhas. O "A receber" e o de hoje e nao muda com ele. */
export function recebidoNoPeriodo(b: Bonificacao, periodo: Periodo, hoje: Date = new Date()): number {
  if (b.recebido != null) return b.recebido;
  return b.campanhas.reduce((n, c) => n + centavos(pagoNoPeriodo(c, periodo, hoje)), 0) / 100;
}

const indicacoes = (n: number) => (n === 1 ? "1 indicação" : `${n} indicações`);

/** A linha de baixo do cartao em Abertas: "A receber · chega em 30/12" ou "Juntando · 2 indicações". */
export function estadoAberto(c: CampanhaDaBonificacao): string {
  if (!c.aReceber) return `Juntando · ${indicacoes(c.juntando)}`;
  return c.previsto ? `A receber · chega em ${diaEMes(c.previsto)}` : "A receber";
}

/** A linha de baixo do cartao em Pagas. */
export function estadoPago(c: CampanhaDaBonificacao): string {
  const dia = diaEMes(c.pagamentos[0]?.dia);
  return dia ? `Último pagamento em ${dia}` : "Paga";
}

/** Embaixo do valor, no detalhe: quando o dinheiro chega. */
export function quandoChega(c: CampanhaDaBonificacao): string {
  if (c.aberto <= 0) return "Tudo pago";
  if (!c.aReceber) return "Juntando";
  return c.previsto ? `Chega em ${diaEMes(c.previsto)}` : "A receber";
}

/** GET /referrals/me/bonus (DEC-479, contrato de 24/12): os totais e as campanhas prontos, no periodo. */
export type BonusDoServidor = {
  total: number;
  /** pending_release + to_receive: o "A receber" da tela. */
  open: number;
  received_in_period: number;
  campaigns?: {
    campaign_id?: string | null;
    name?: string | null;
    starts_at?: string | null;
    ends_at?: string | null;
    open: number;
    to_receive: number;
    pending_release_count: number;
    received_in_period: number;
    /** Tudo o que a campanha ja pagou. */
    received: number;
    /** open + received: nao depende do periodo. */
    total_all_time?: number | null;
    expected_on?: string | null;
    payments?: { day: string; amount: number }[] | null;
  }[] | null;
};

export function bonificacaoDoServidor(b: BonusDoServidor, agora: Date = new Date()): Bonificacao {
  const hoje = diaIso(agora) as string;
  return {
    aReceber: Number(b.open),
    recebido: Number(b.received_in_period),
    total: Number(b.total),
    campanhas: (b.campaigns ?? []).map((c) => ({
      id: c.campaign_id ?? c.name ?? "sem-campanha",
      nome: c.name?.trim() || "Bonificação",
      aberto: Number(c.open),
      pago: Number(c.received),
      pagoNoPeriodo: Number(c.received_in_period),
      total: c.total_all_time == null ? undefined : Number(c.total_all_time),
      juntando: c.pending_release_count,
      aReceber: Number(c.to_receive) > 0,
      previsto: c.expected_on && c.expected_on >= hoje ? c.expected_on : null,
      periodo: periodoDaCampanha(c, agora),
      pagamentos: (c.payments ?? [])
        .map((p) => ({ dia: p.day, valor: Number(p.amount) }))
        .sort((x, y) => y.dia.localeCompare(x.dia)),
    })),
  };
}

/** A conta pronta do servidor; sem a rota no ar, a montada aqui com os premios. */
export async function buscarBonificacao(comBalanco: boolean, periodo: Periodo, hoje?: Date): Promise<Bonificacao> {
  const pronta = await api
    .get<BonusDoServidor>("/referrals/me/bonus", { params: datasDoPeriodo(periodo, hoje) })
    .then((r) => (r.data?.open == null ? null : bonificacaoDoServidor(r.data)))
    .catch(() => null);
  return pronta ?? montarDosPremios(comBalanco);
}

/**
 * Le tudo o que a tela mostra. So os premios sao obrigatorios (o erro sobe: melhor avisar do que
 * mostrar R$ 0,00); o periodo e a data prevista sao complemento. O balance e so do profissional.
 */
async function montarDosPremios(comBalanco: boolean): Promise<Bonificacao> {
  const [premios, campanhas, pendentes] = await Promise.all([
    api.get<PremioDaBonificacao[]>("/referrals/me/credits").then((r) => r.data),
    api.get<Campanha[]>("/campaigns/me").then((r) => r.data).catch((): Campanha[] => []),
    comBalanco
      ? api.get<{ pending?: Pendente[] }>("/professional/me/balance").then((r) => r.data?.pending).catch((): Pendente[] => [])
      : Promise.resolve([]),
  ]);
  const lista = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);
  return montarBonificacao(lista(premios), lista(campanhas), lista(pendentes));
}

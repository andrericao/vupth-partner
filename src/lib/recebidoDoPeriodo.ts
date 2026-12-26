import type { ParcelasDoServidor, ProfessionalReport } from "@store/professional.store";

// DEC-531: atendimento concluído conta como recebido, salvo o "Não recebi" e o Pix do app ainda não
// pago; esses vão para "A receber", e quem deve é o cliente. Quem diz qual é qual é o servidor
// (`received` em cada corte). Servidor antigo não manda o campo: tudo conta, como antes.
type Relatorio = ProfessionalReport | null | undefined;

const dizOsRecebidos = (r: Relatorio) => !!r?.cuts?.some((c) => c.received != null);

/** Este atendimento conta em "Você recebeu"? */
export function foiRecebido(r: Relatorio, atendimentoId: string): boolean {
  return r?.cuts?.find((c) => c.attendance_id === atendimentoId)?.received !== false;
}

/** As parcelas que somam "Você recebeu": só dos recebidos. */
export function parcelasRecebidas(r: Relatorio): ParcelasDoServidor | null {
  return (dizOsRecebidos(r) ? r?.parcels_paid_total : r?.parcels_total) ?? null;
}

/** O que os clientes ainda devem no período; null = nada. `nadaRecebido`: não há recebido para mostrar. */
export function aReceberDoPeriodo(r: Relatorio): { valor: number; quantos: number; nadaRecebido: boolean } | null {
  const quantos = Number(r?.paymentPendingCount ?? 0);
  if (!dizOsRecebidos(r) || quantos <= 0) return null;
  return {
    valor: Number(r?.paymentPendingValue ?? 0),
    quantos,
    nadaRecebido: !!r?.cuts?.every((c) => c.received === false),
  };
}

/** "Você recebeu" sem a conta do período. Servidor antigo, sem `netRevenue`, cai no total. */
export function recebidoDoRelatorio(r: Relatorio): number {
  const valor = (dizOsRecebidos(r) ? r?.receives_total : null) ?? r?.netRevenue ?? r?.totalRevenue;
  return Number(valor) || 0;
}

/** Quanto os clientes já pagaram: o total, menos o que ainda devem. */
export function clientesPagaram(r: Relatorio): number {
  return Math.round((Number(r?.totalRevenue ?? 0) - (aReceberDoPeriodo(r)?.valor ?? 0)) * 100) / 100;
}

/** "Mais R$ 32,90 a receber, de 1 atendimento." */
export function fraseAReceber(valor: string, quantos: number): string {
  return `Mais ${valor} a receber, de ${quantos} ${quantos === 1 ? "atendimento" : "atendimentos"}.`;
}

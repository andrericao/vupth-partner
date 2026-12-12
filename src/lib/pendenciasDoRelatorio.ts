import { formatarReais } from "@lib/dinheiro";
import type { CorteDoRelatorio, ProfessionalReport } from "@store/professional.store";

// relatorio-com-pendencias (DEC-109; Backend de0af2e): em Relatorios, o que o
// profissional recebe, as taxas e a divida do pagamento por fora, no periodo e
// por corte. Sem multa e sem lucro do app. A divida de teste (flag do Painel
// desligada) aparece a parte, marcada como teste.
export type ResumoDePendencias = {
  recebe: number | null;
  taxas: number | null;
  divida: number;
  simulada: number;
  /** abatimento-na-divida (DEC-343): o que os servicos pagos pelo Asaas abateram da divida no periodo. */
  abatido: number;
};

const numero = (v: unknown): number | null => {
  const n = Number(v);
  return v == null || !Number.isFinite(n) ? null : n;
};

/** Sem nenhum dos campos (backend antigo), null: a secao nem aparece. */
export function resumoDePendencias(r: ProfessionalReport | null | undefined): ResumoDePendencias | null {
  if (!r) return null;
  const recebe = numero(r.receives_total);
  const taxas = numero(r.fees_total);
  const divida = numero(r.pending_debt_total);
  const simulada = numero(r.pending_debt_simulated_total);
  if (recebe === null && taxas === null && divida === null && simulada === null) return null;
  // DEC-343: o abatimento vem no `pending_debt` do corte, negativo, e o total do
  // periodo ja o desconta. A tela mostra os dois lados: a divida (so os cortes
  // por fora) e o abatido (os cortes pagos pelo Asaas).
  const abatido = (r.cuts ?? []).reduce((soma, c) => {
    const v = numero(c.pending_debt) ?? 0;
    return v < 0 ? soma - v : soma;
  }, 0);
  return {
    recebe,
    taxas,
    divida: Math.max(0, (divida ?? 0) + abatido),
    simulada: simulada ?? 0,
    abatido: Math.round(abatido * 100) / 100,
  };
}

/**
 * O numero do topo sem a conta do periodo; backend antigo, sem `netRevenue`, cai no total.
 * voce-recebe-com-a-chave-desligada (DEC-186): desde o Backend 1db8ba8 (no staging em f205b75),
 * `receives` e `netRevenue` ja seguem a chave de taxa (desligada: o total que o cliente pagou).
 * O app mostra o que o Backend manda, sem somar as taxas (antes somava, com o total como teto).
 */
export function recebidoDoRelatorio(r: ProfessionalReport | null | undefined): number {
  return numero(r?.netRevenue) ?? numero(r?.totalRevenue) ?? 0;
}

export type ParteDoCorte = { texto: string; taxa: boolean };

/** "Recebe R$ 27,00 · Taxas R$ 3,00 · Dívida R$ 2,90"; so o que vier. */
export function linhaDoCorte(c: CorteDoRelatorio): string {
  return partesDoCorte(c).map((p) => p.texto).join(" · ");
}

/** As partes da linha do corte; a de taxas vem marcada, para a tela riscar (PAR-6). */
export function partesDoCorte(c: CorteDoRelatorio): ParteDoCorte[] {
  const partes: ParteDoCorte[] = [];
  const taxas = numero(c.fees);
  const recebe = numero(c.receives);
  const divida = numero(c.pending_debt) ?? 0;
  const simulada = numero(c.pending_debt_simulated) ?? 0;
  if (recebe !== null) partes.push({ texto: `Recebe ${formatarReais(recebe)}`, taxa: false });
  if (taxas !== null) partes.push({ texto: `Taxas ${formatarReais(taxas)}`, taxa: true });
  if (divida > 0) partes.push({ texto: `Dívida ${formatarReais(divida)}`, taxa: false });
  else if (divida < 0) partes.push({ texto: `Abatido da dívida ${formatarReais(-divida)}`, taxa: false });
  else if (simulada > 0) partes.push({ texto: `Dívida ${formatarReais(simulada)} (teste)`, taxa: false });
  return partes;
}

/** "14:30" do fim do corte, na hora do aparelho; sem data valida, "". */
export function horaDoCorte(c: Pick<CorteDoRelatorio, "finished_at">): string {
  if (!c.finished_at) return "";
  const d = new Date(c.finished_at);
  if (isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

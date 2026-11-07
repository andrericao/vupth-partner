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
  return { recebe, taxas, divida: divida ?? 0, simulada: simulada ?? 0 };
}

/**
 * voce-recebe-com-a-chave-desligada (Andre, 07/11): o Backend manda em `receives` so o valor
 * declarado. Com a chave desligada, nada e descontado: o profissional recebe tambem as taxas.
 * campos-seguem-a-chave (BAK 882f20f): depois do deploy, `receives` ja vem com o total. O `total`
 * do cliente e o teto, para nao somar as taxas duas vezes.
 */
export function recebeComAChave(
  recebe: number | null,
  taxas: number | null,
  taxasAtivas: boolean,
  total: number | null = null
): number | null {
  if (recebe === null || taxasAtivas) return recebe;
  const soma = Math.round((recebe + (taxas ?? 0)) * 100) / 100;
  return total === null ? soma : Math.min(soma, Math.max(recebe, total));
}

/** O numero do topo sem a conta do periodo; backend antigo, sem `netRevenue`, cai no total. */
export function recebidoDoRelatorio(r: ProfessionalReport | null | undefined, taxasAtivas: boolean): number {
  const liquido = numero(r?.netRevenue);
  if (liquido === null) return numero(r?.totalRevenue) ?? 0;
  return recebeComAChave(liquido, numero(r?.fees_total), taxasAtivas, numero(r?.totalRevenue)) ?? 0;
}

export type ParteDoCorte = { texto: string; taxa: boolean };

/** "Recebe R$ 27,00 · Taxas R$ 3,00 · Dívida R$ 2,90"; so o que vier. */
export function linhaDoCorte(c: CorteDoRelatorio): string {
  return partesDoCorte(c).map((p) => p.texto).join(" · ");
}

/** As partes da linha do corte; a de taxas vem marcada, para a tela riscar (PAR-6). */
export function partesDoCorte(c: CorteDoRelatorio, taxasAtivas = true): ParteDoCorte[] {
  const partes: ParteDoCorte[] = [];
  const taxas = numero(c.fees);
  const recebe = recebeComAChave(numero(c.receives), taxas, taxasAtivas, numero(c.total_value));
  const divida = numero(c.pending_debt) ?? 0;
  const simulada = numero(c.pending_debt_simulated) ?? 0;
  if (recebe !== null) partes.push({ texto: `Recebe ${formatarReais(recebe)}`, taxa: false });
  if (taxas !== null) partes.push({ texto: `Taxas ${formatarReais(taxas)}`, taxa: true });
  if (divida > 0) partes.push({ texto: `Dívida ${formatarReais(divida)}`, taxa: false });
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

import { MINUTOS_PADRAO, lerMinutos } from "@lib/tempoDoServico";

// deixar-agindo (DEC-539, 540 e 542): o serviço pode ter dois tempos. A aplicação ocupa o
// profissional; no tempo agindo ele atende outro. O servidor guarda o total e a aplicação.
export type Tempos = {
  temAgindo: boolean;
  total: string;
  aplicacao: string;
  agindo: string;
};

export const TEMPOS_VAZIOS: Tempos = { temAgindo: false, total: String(MINUTOS_PADRAO), aplicacao: "", agindo: "" };

type ServicoComTempo = { estimatedMinutes?: number | null; application_minutes?: number | null };

/** O que o servidor gravou, nos campos da tela. */
export function temposDoServico(s: ServicoComTempo): Tempos {
  const total = s.estimatedMinutes ?? MINUTOS_PADRAO;
  const aplicacao = s.application_minutes ?? null;
  return aplicacao == null
    ? { ...TEMPOS_VAZIOS, total: String(total) }
    : { temAgindo: true, total: String(total), aplicacao: String(aplicacao), agindo: String(total - aplicacao) };
}

const numero = (texto: string) => parseInt(texto, 10) || 0;

/** O texto do que falta, como no mockup; vazio quando está completo. */
export function faltaNosTempos(t: Tempos): string {
  if (!t.temAgindo) return numero(t.total) ? "" : "Informe o tempo do serviço.";
  if (!numero(t.aplicacao)) return "Informe quantos minutos a aplicação ocupa você.";
  return numero(t.agindo) ? "" : "Informe quantos minutos o produto fica agindo.";
}

/** "Total: 60 min. Ocupa você por 15 min."; vazio sem tempo agindo ou incompleto. */
export function resumoDosTempos(t: Tempos): string {
  if (!t.temAgindo || faltaNosTempos(t)) return "";
  return `Total: ${numero(t.aplicacao) + numero(t.agindo)} min. Ocupa você por ${numero(t.aplicacao)} min.`;
}

/** O que vai ao servidor. `aplicacao` null = serviço comum. Null = tempo inválido (o total vai de 5 a 480). */
export function lerTempos(t: Tempos): { total: number; aplicacao: number | null } | null {
  if (faltaNosTempos(t)) return null;
  const aplicacao = t.temAgindo ? numero(t.aplicacao) : null;
  const total = lerMinutos(aplicacao == null ? t.total : String(aplicacao + numero(t.agindo)));
  return total == null ? null : { total, aplicacao };
}

/** O campo da edição: grava a aplicação, tira a que havia, ou não manda nada (serviço comum). */
export function corpoDaAplicacao(
  aplicacao: number | null,
  tinha: boolean
): { application_minutes?: number; clear_application_minutes?: true } {
  if (aplicacao != null) return { application_minutes: aplicacao };
  return tinha ? { clear_application_minutes: true } : {};
}

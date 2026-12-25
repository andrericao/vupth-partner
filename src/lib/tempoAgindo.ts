import { MINUTOS_PADRAO, lerMinutos } from "@lib/tempoDoServico";

// deixar-agindo (DEC-539 e 555): o serviço pode ter três tempos. Aplicação e finalização ocupam
// o profissional; no tempo agindo ele atende outro. A finalização é opcional. O servidor guarda
// o total, a aplicação e a finalização.
export type Tempos = {
  temAgindo: boolean;
  total: string;
  aplicacao: string;
  agindo: string;
  finalizacao: string;
};

export const TEMPOS_VAZIOS: Tempos = { temAgindo: false, total: String(MINUTOS_PADRAO), aplicacao: "", agindo: "", finalizacao: "" };

type ServicoComTempo = { estimatedMinutes?: number | null; application_minutes?: number | null; finishing_minutes?: number | null };

/** O que o servidor gravou, nos campos da tela. */
export function temposDoServico(s: ServicoComTempo): Tempos {
  const total = s.estimatedMinutes ?? MINUTOS_PADRAO;
  const aplicacao = s.application_minutes ?? null;
  if (aplicacao == null) return { ...TEMPOS_VAZIOS, total: String(total) };
  const finalizacao = s.finishing_minutes ?? 0;
  return {
    temAgindo: true,
    total: String(total),
    aplicacao: String(aplicacao),
    agindo: String(total - aplicacao - finalizacao),
    finalizacao: finalizacao ? String(finalizacao) : "",
  };
}

const numero = (texto: string) => parseInt(texto, 10) || 0;

/** O texto do que falta, como no mockup; vazio quando está completo. */
export function faltaNosTempos(t: Tempos): string {
  if (!t.temAgindo) return numero(t.total) ? "" : "Informe o tempo do serviço.";
  if (!numero(t.aplicacao)) return "Informe quantos minutos leva a aplicação.";
  return numero(t.agindo) ? "" : "Informe quantos minutos o produto fica agindo.";
}

/** "Total: 60 min. Ocupa você por 30 min."; vazio sem tempo agindo ou incompleto. */
export function resumoDosTempos(t: Tempos): string {
  if (!t.temAgindo || faltaNosTempos(t)) return "";
  const ocupa = numero(t.aplicacao) + numero(t.finalizacao);
  return `Total: ${ocupa + numero(t.agindo)} min. Ocupa você por ${ocupa} min.`;
}

type Lidos = { total: number; aplicacao: number | null; finalizacao: number };

/** O que vai ao servidor. `aplicacao` null = serviço comum. Null = tempo inválido (o total vai de 5 a 480). */
export function lerTempos(t: Tempos): Lidos | null {
  if (faltaNosTempos(t)) return null;
  const aplicacao = t.temAgindo ? numero(t.aplicacao) : null;
  const finalizacao = t.temAgindo ? numero(t.finalizacao) : 0;
  const total = lerMinutos(aplicacao == null ? t.total : String(aplicacao + numero(t.agindo) + finalizacao));
  return total == null ? null : { total, aplicacao, finalizacao };
}

/** Os campos da edição: grava os tempos, tira os que havia, ou não manda nada (serviço comum). */
export function corpoDosTempos(
  { aplicacao, finalizacao }: Pick<Lidos, "aplicacao" | "finalizacao">,
  tinha: boolean
): { application_minutes?: number; finishing_minutes?: number; clear_application_minutes?: true } {
  if (aplicacao != null) return { application_minutes: aplicacao, finishing_minutes: finalizacao };
  return tinha ? { clear_application_minutes: true } : {};
}

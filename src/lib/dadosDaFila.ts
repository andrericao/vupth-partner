// dados-da-fila-no-relatorio (DEC-310, contrato do Backend BAK-19 de 10/12, PR #151).
// GET /professional/me/reports/queue: saidas da fila, resposta a queda brusca e
// acerto da previsao no periodo. A posicao so vem com a exibicao de posicao ligada.
import { api } from "@lib/api";

export type SaidaDaFila = {
  attendance_id: string;
  left_at: string;
  by: "CLIENT" | "PROFESSIONAL";
  waited_minutes: number | null;
  expected_start: string | null;
  position: number | null;
};

export type RespostaDaQueda = "OK" | "NEED_TIME" | "PASS_TURN" | "LEFT" | "VACANCY_TAKEN" | "NO_RESPONSE";

export type DadosDaFila = {
  position_shown: boolean;
  left: {
    total: number;
    by_client: number;
    by_professional: number;
    avg_waited_minutes: number | null;
    items: SaidaDaFila[];
  };
  sudden_drop: { total: number; responses: Record<RespostaDaQueda, number> };
  forecast: {
    attendances: number;
    avg_changes: number | null;
    first_error_avg_minutes: number | null;
    last_error_avg_minutes: number | null;
  };
};

export async function buscarDadosDaFila(dateFrom: string, dateTo: string): Promise<DadosDaFila> {
  const { data } = await api.get("/professional/me/reports/queue", { params: { dateFrom, dateTo } });
  return data;
}

const ROTULO_DA_RESPOSTA: Record<RespostaDaQueda, string> = {
  OK: "Tudo bem",
  NEED_TIME: "Precisa de tempo",
  PASS_TURN: "Passou a vez",
  LEFT: "Saiu da fila",
  VACANCY_TAKEN: "Vaga já ocupada",
  NO_RESPONSE: "Sem resposta",
};

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const min = (v: number) => `${Math.round(v)} min`;
const pad = (x: number) => String(x).padStart(2, "0");

function hora(iso: string | null | undefined): string | null {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Uma saida: "10/12 14:05 · saiu sozinho depois de 20 min · era o 2º". */
export function linhaDaSaida(s: SaidaDaFila, posicaoVisivel: boolean): string {
  const partes = [hora(s.left_at) ?? "—", s.by === "PROFESSIONAL" ? "você tirou" : "saiu sozinho"];
  if (s.waited_minutes != null) partes[1] += ` depois de ${min(s.waited_minutes)}`;
  if (posicaoVisivel && s.position != null) partes.push(`era o ${s.position}º`);
  return partes.join(" · ");
}

export type ResumoDaFila = {
  saidas: string | null;
  esperaMedia: string | null;
  ultimas: string[];
  quedas: string | null;
  respostas: string[];
  previsao: string | null;
  erro: string | null;
};

/** O que a tela mostra; null quando o periodo nao tem nada da fila. */
export function resumoDaFila(d: DadosDaFila | null | undefined, maxItens = 5): ResumoDaFila | null {
  if (!d) return null;
  const left = d.left ?? ({} as DadosDaFila["left"]);
  const queda = d.sudden_drop ?? ({} as DadosDaFila["sudden_drop"]);
  const prev = d.forecast ?? ({} as DadosDaFila["forecast"]);
  const total = n(left.total);
  const quedas = n(queda.total);
  const atendimentos = n(prev.attendances);
  if (total === 0 && quedas === 0 && atendimentos === 0) return null;

  const respostas = (Object.keys(ROTULO_DA_RESPOSTA) as RespostaDaQueda[])
    .filter((k) => n(queda.responses?.[k]) > 0)
    .map((k) => `${ROTULO_DA_RESPOSTA[k]}: ${n(queda.responses?.[k])}`);

  let erro: string | null = null;
  if (prev.first_error_avg_minutes != null && prev.last_error_avg_minutes != null) {
    erro = `Erro médio: ${min(prev.first_error_avg_minutes)} na primeira previsão, ${min(prev.last_error_avg_minutes)} na última.`;
  }

  return {
    saidas:
      total > 0
        ? `${total} ${total === 1 ? "saída" : "saídas"}: ${n(left.by_client)} por conta do cliente, ${n(left.by_professional)} por você.`
        : null,
    esperaMedia: total > 0 && left.avg_waited_minutes != null ? `Esperaram ${min(left.avg_waited_minutes)} em média antes de sair.` : null,
    ultimas: (left.items ?? []).slice(0, maxItens).map((s) => linhaDaSaida(s, !!d.position_shown)),
    quedas: quedas > 0 ? `${quedas} ${quedas === 1 ? "queda avisada" : "quedas avisadas"}` : null,
    respostas,
    previsao:
      atendimentos > 0
        ? `${atendimentos} ${atendimentos === 1 ? "atendimento" : "atendimentos"}` +
          (prev.avg_changes != null ? `; a previsão mudou ${prev.avg_changes.toFixed(1).replace(".", ",")} vezes em média.` : ".")
        : null,
    erro,
  };
}

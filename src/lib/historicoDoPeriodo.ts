import { periodRange } from "@lib/time";

/**
 * Parametros do historico do Meu dia: o profissional, o status escolhido e o
 * MESMO periodo do resumo. Sem datas, o GET /attendances devolvia a vida
 * inteira do profissional a cada foco da aba (desempenho, Andre 25/09).
 */
export function paramsDoHistorico(
  professionalId: string,
  filtro: string,
  periodo: "day" | "week" | "month",
  agora: Date = new Date()
): Record<string, string> {
  const params: Record<string, string> = { professionalId, ...periodRange(periodo, agora) };
  if (filtro !== "ALL") params.status = filtro;
  return params;
}

/**
 * teto-de-busca-12-meses (Andre 13/11): o historico da LOJA (Atendimentos, do dono) pedia a
 * vida inteira, sem datas e sem pagina. Agora leva o periodo, como o Meu dia.
 */
export function paramsDoHistoricoDaLoja(
  establishmentId: string,
  filtro: string,
  periodo: "day" | "week" | "month",
  agora: Date = new Date()
): Record<string, string> {
  const params: Record<string, string> = { establishmentId, ...periodRange(periodo, agora) };
  if (filtro !== "ALL") params.status = filtro;
  return params;
}

/**
 * O chip do historico SEM filtro de status. Era "Todos", e ao lado de "Nenhum
 * atendimento hoje" parecia prometer a vida inteira (Andre, 26/09). Diz o
 * periodo que a lista de fato mostra.
 */
export function rotuloDoFiltroSemStatus(periodo: "day" | "week" | "month"): string {
  return periodo === "day" ? "Hoje" : periodo === "week" ? "7 dias" : "30 dias";
}

/**
 * historico-paginado (Backend cefac04): a rolagem chegou perto do fim — hora
 * de pedir a proxima pagina do historico (faltam menos de 400 px).
 */
export function pertoDoFim(e: {
  contentOffset: { y: number };
  layoutMeasurement: { height: number };
  contentSize: { height: number };
}): boolean {
  return e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 400;
}

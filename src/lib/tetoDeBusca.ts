// teto-de-busca-12-meses (Andre 13/11; Backend 39461dc, SearchPeriod): uma consulta de
// historico ou relatorio cobre no maximo 12 meses. O servidor recusa o que passa disso com
// 422 PERIOD_TOO_LONG, mas quem usa o app nao ve erro: a tela nao deixa pedir e manda ao Suporte.

export const TETO_EM_MESES = 12;

export const AVISO_DO_TETO = "Até 12 meses por consulta. Para períodos maiores, peça ao Suporte.";

/** Histórico: itens por pagina (o padrao do Backend desde o 39461dc; o maximo e 100). */
export const PAGINA_DO_HISTORICO = 25;

/** "aaaa-mm-dd" + 12 meses, como o LocalDate.plusMonths do Backend (29/02 vira 28/02). */
function maisDozeMeses(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]) + TETO_EM_MESES / 12, Number(m[2]), Number(m[3])];
  const ultimoDia = new Date(ano, mes, 0).getDate();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${ano}-${p(mes)}-${p(Math.min(dia, ultimoDia))}`;
}

/** O periodo pedido passa de 12 meses? A mesma conta do servidor; data torta nao passa. */
export function passaDoTeto(dateFrom: string, dateTo: string): boolean {
  const limite = maisDozeMeses(dateFrom);
  if (!limite || !/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) return false;
  return dateTo > limite;
}

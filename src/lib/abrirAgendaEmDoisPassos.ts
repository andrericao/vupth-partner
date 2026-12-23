import { podeAbrir, type DiaDaAgenda } from "@lib/agendaAberta";

// abertura-de-agenda-por-calendario (DEC-467): as regras puras das 2 telas do
// AbrirAgenda. Quem desenha e o componente; aqui so o estado de cada dia e os textos.

/** O estado de um dia no calendario: liberado, nao liberado, selecionado ou apagado. */
export type EstadoNaSelecao = "apagado" | "liberado" | "nao-liberado" | "selecionado";

/**
 * 1 de 2 · Selecionar dias: passado e dia que nao da para abrir (loja fechada,
 * sem horario) ficam apagados; o resto e nao liberado, ou selecionado se ele tocou.
 *
 * "Liberado" e o dia em que o cliente ja agenda direto (`agenda_released`, DEC-456): a semana
 * montada, ou hoje com a loja aberta, mesmo que a semana feche hoje. O dia que ele abriu a mao
 * sem ter semana segue "liberado", com o aviso de que so chegam solicitacoes.
 */
export function estadoNaSelecao(
  date: string,
  hoje: string,
  dia: DiaDaAgenda | undefined,
  marcado: boolean,
): EstadoNaSelecao {
  if (date < hoje || !dia) return "apagado";
  if (dia.openedByMe) return "liberado";
  if (dia.agendaReleased && date === hoje) return marcado ? "selecionado" : "liberado";
  if (!podeAbrir(dia)) return "apagado";
  if (marcado) return "selecionado";
  return dia.agendaReleased ? "liberado" : "nao-liberado";
}

/** 2 de 2 · Definicao de horarios: so os escolhidos aparecem (e respondem); o resto apaga. */
export function estadoNosHorarios(marcado: boolean): EstadoNaSelecao {
  return marcado ? "selecionado" : "apagado";
}

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** "2026-12-25" -> "Sexta, 25/12". Meio-dia: o fuso nao muda o dia. */
export function nomeDaData(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return `${DIAS[d.getDay()]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** O texto da confirmacao ao salvar: quantos dias, quais, e os de horario proprio. */
export function resumoDaLiberacao(
  datas: string[],
  proprios: { date: string; opens: string; closes: string }[],
): string {
  const n = datas.length;
  const cabeca = `${n === 1 ? "1 dia fica aberto" : `${n} dias ficam abertos`} para os clientes marcarem: ${datas
    .map(nomeDaData)
    .join(" · ")}.`;
  if (proprios.length === 0) return `${cabeca} Todos com o horário de sempre.`;
  return `${cabeca} Horário próprio: ${proprios
    .map((p) => `${nomeDaData(p.date)} (${p.opens} às ${p.closes})`)
    .join(" · ")}.`;
}

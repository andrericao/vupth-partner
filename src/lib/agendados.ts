import { api } from "@lib/api";
import { horaComFuso, naLoja } from "@lib/fusoDaLoja";
import { isoDate } from "@lib/time";
import type { AttendanceHistoryItem } from "@lib/types";

// agenda-do-profissional-partner: o que o profissional tem marcado nos proximos
// dias. Contrato do Backend: GET /attendances?professionalId=&dateFrom=&dateTo=
// &status=SCHEDULED&size=100. agenda-pelo-profissional (DEC-299): ate 90 dias,
// pagina a pagina, mais os horarios futuros (INTENTION) de
// GET /attendances/intentions/professional/me.
export const DIAS_A_FRENTE = 90;
const POR_PAGINA = 100;
const MAXIMO_DE_PAGINAS = 10;

// fuso-da-loja (DEC-519): perto da meia-noite o celular pode ja estar no dia seguinte ao da loja. A
// busca comeca no dia do fuso mais atrasado do pais; o que sobra sai no `aPartirDeHoje`.
const FUSO_MAIS_ATRASADO = "America/Rio_Branco";

export function paramsDosAgendados(professionalId: string, agora: Date = new Date(), page = 0) {
  const ate = new Date(agora);
  ate.setDate(ate.getDate() + DIAS_A_FRENTE);
  return {
    professionalId,
    dateFrom: [isoDate(agora), naLoja(agora, FUSO_MAIS_ATRASADO)!.dia].sort()[0],
    dateTo: isoDate(ate),
    status: "SCHEDULED",
    page,
    size: POR_PAGINA,
  };
}

export type Agendado = AttendanceHistoryItem & { booked_by_professional?: boolean; client_phone?: string | null };

/** Um horario futuro (INTENTION) no formato da lista. */
export function agendadoDaIntencao(i: any): Agendado {
  return {
    id: i.id,
    clientName: i.clientName,
    services: i.services ?? [],
    totalValue: i.totalValue,
    scheduledTime: i.estimatedStartTime ?? i.desiredTime,
    time_zone: i.time_zone ?? null,
    prepay_required: !!i.prepay_required,
    booked_by_professional: !!i.booked_by_professional,
    client_phone: i.client_phone ?? null,
  } as Agendado;
}

async function buscarDaFila(professionalId: string, agora: Date): Promise<Agendado[]> {
  const todos: Agendado[] = [];
  for (let page = 0; page < MAXIMO_DE_PAGINAS; page++) {
    const { data } = await api.get("/attendances", { params: paramsDosAgendados(professionalId, agora, page) });
    const itens: Agendado[] = Array.isArray(data) ? data : (data?.items ?? []);
    todos.push(...itens);
    if (itens.length < POR_PAGINA) break;
  }
  return todos;
}

/** So o que cai de hoje em diante, no dia da loja. Data que nao se le fica (some no agrupar). */
export function aPartirDeHoje(itens: Agendado[], agora: Date): Agendado[] {
  return itens.filter((i) => {
    const dia = naLoja(i.scheduledTime, i.time_zone)?.dia;
    return !dia || dia >= naLoja(agora, i.time_zone)!.dia;
  });
}

export async function buscarAgendados(professionalId: string, agora: Date = new Date()): Promise<Agendado[]> {
  const [daFila, futuros] = await Promise.all([
    buscarDaFila(professionalId, agora),
    api.get("/attendances/intentions/professional/me"),
  ]);
  const vistos = new Set(daFila.map((i) => i.id));
  const intencoes: any[] = futuros.data?.intentions ?? [];
  return [...aPartirDeHoje(daFila, agora), ...intencoes.filter((i) => !vistos.has(i.id)).map(agendadoDaIntencao)];
}

export type DiaAgendado = { dia: string; titulo: string; itens: Agendado[] };

/** "Hoje", "Amanhã" ou "qua., 24/10", conforme a distancia de `agora`. */
export function tituloDoDia(dia: string, agora: Date = new Date(), fuso?: string | null): string {
  const hoje = naLoja(agora, fuso)!.dia;
  const [a, m, d] = dia.split("-").map(Number);
  if (dia === hoje) return "Hoje";
  if (isoDate(new Date(a, m - 1, d - 1)) === hoje) return "Amanhã";
  const nome = new Date(a, m - 1, d).toLocaleDateString("pt-BR", { weekday: "short" });
  return `${nome} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

/** Agrupa por dia (o da loja) e ordena pelo horario; dias sem agendamento nao aparecem. */
export function agruparPorDia(itens: Agendado[], agora: Date = new Date()): DiaAgendado[] {
  const validos = itens
    .filter((i) => i.scheduledTime && !Number.isNaN(new Date(i.scheduledTime).getTime()))
    .sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());
  const mapa = new Map<string, Agendado[]>();
  for (const i of validos) {
    const dia = naLoja(i.scheduledTime, i.time_zone)!.dia;
    mapa.set(dia, [...(mapa.get(dia) ?? []), i]);
  }
  return [...mapa.entries()].map(([dia, lista]) => ({ dia, titulo: tituloDoDia(dia, agora, lista[0].time_zone), itens: lista }));
}

export function horaDoAgendado(i: AttendanceHistoryItem): string {
  return horaComFuso(i.scheduledTime, i.time_zone) ?? "--:--";
}

/** Etiqueta do agendamento de quem tem 3 faltas ou saidas (tres-faltas-pagar-adiantado). */
export function etiquetaDoAgendado(i: AttendanceHistoryItem): string | null {
  return i.prepay_required ? "Pagamento adiantado" : null;
}

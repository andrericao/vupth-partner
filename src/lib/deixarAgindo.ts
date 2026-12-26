import type { AttendanceInQueue } from "@lib/types";

// deixar-agindo (DEC-539 a 567): o produto age sozinho e o profissional atende outro. O cronômetro
// é a conta até `ends_at` e só lembra: chegar a zero não muda nada.
type ComTempo = Pick<AttendanceInQueue, "status" | "processing" | "estimatedMinutes">;

export const PASSO_DO_TEMPO = 5;
const MAXIMO = 480;
export const temTempoAgindo = (a: ComTempo | null | undefined) => !!a?.processing;

export const noAcabamento = (a: ComTempo | null | undefined) =>
  a?.status === "IN_PROGRESS" && a.processing?.stage === "FINISHING";

export const emRevisao = (a: ComTempo | null | undefined) =>
  a?.status === "IN_PROGRESS" && !noAcabamento(a) && (a.processing?.review_count ?? 0) > 0;

/** Revisão ou acabamento: uma por vez, e sem "Pausar" (DEC-542). */
export const etapaAberta = (a: ComTempo | null | undefined): "revisão" | "acabamento" | null =>
  noAcabamento(a) ? "acabamento" : emRevisao(a) ? "revisão" : null;

/** A etapa da trilha: 0 aplicação (e a segunda demão), 1 agindo, 2 acabamento (DEC-564). */
export const etapaDaTrilha = (a: ComTempo): 0 | 1 | 2 => (a.status === "PROCESSING" ? 1 : noAcabamento(a) ? 2 : 0);

/** Os minutos de cada etapa; sem acabamento, são duas. */
export function minutosDaTrilha(a: ComTempo): number[] {
  const aplicacao = a.processing?.application_minutes ?? 0;
  const acabamento = a.processing?.finishing_minutes ?? 0;
  const agindo = Math.max(0, (a.estimatedMinutes ?? 0) - aplicacao - acabamento);
  return acabamento ? [aplicacao, agindo, acabamento] : [aplicacao, agindo];
}

/** O menor tempo primeiro (DEC-548). */
export function porTempo<T extends ComTempo>(lista: T[]): T[] {
  const fim = (a: T) => new Date(a.processing?.ends_at ?? NaN).getTime() || Infinity;
  return [...lista].sort((a, b) => (fim(a) === fim(b) ? 0 : fim(a) - fim(b)));
}

/** De 0 a 1: quanto do tempo já passou. */
export function parteQueAgiu(p: AttendanceInQueue["processing"], agoraMs: number): number {
  const inicio = new Date(p?.started_at ?? NaN).getTime();
  const fim = new Date(p?.ends_at ?? NaN).getTime();
  if (agoraMs >= fim) return 1;
  return fim > inicio ? Math.max(0, (agoraMs - inicio) / (fim - inicio)) : 0;
}

/** Minutos que faltam; zero ou negativo = já completou. Sem hora de fim: null. */
export function minutosQueFaltam(fim: string | null | undefined, agoraMs: number): number | null {
  const ms = fim ? new Date(fim).getTime() - agoraMs : NaN;
  return Number.isNaN(ms) ? null : Math.ceil(ms / 60_000);
}

export function textoDoTempo(faltam: number | null): string {
  if (faltam == null) return "";
  if (faltam > 0) return `Faltam ${faltam} min`;
  return faltam < 0 ? `Passou ${-faltam} min` : "Tempo completo";
}

export const mudarTempo = (atual: number, delta: number) =>
  Math.min(MAXIMO, Math.max(PASSO_DO_TEMPO, atual + delta));

/** A chave do cronômetro: cada revisão, e o acabamento, conta do zero. */
export function chaveDoCronometro(a: Pick<AttendanceInQueue, "id"> & ComTempo): string {
  if (noAcabamento(a)) return `${a.id}.f`;
  return emRevisao(a) ? `${a.id}.r${a.processing!.review_count}` : a.id;
}

/** 409 REVIEW_IN_PROGRESS: o nome de quem está em revisão; null = outro erro. */
export function revisaoAberta(error: any): string | null {
  const d = error?.response?.data;
  return d?.code === "REVIEW_IN_PROGRESS" ? (d.client_name ?? "outro cliente") : null;
}

export const avisoDeEtapaAberta = (nome: string, etapa: "revisão" | "acabamento" = "revisão") =>
  `Termine ${etapa === "revisão" ? "a" : "o"} ${etapa} de ${nome} primeiro.`;

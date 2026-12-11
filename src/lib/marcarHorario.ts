// agenda-pelo-profissional (DEC-299): o profissional marca um cliente, com ou
// sem app, ate 90 dias. Contrato do Backend (BAK-15, PRs #142 e #143).
import { api } from "@lib/api";
import { isValidTime } from "@lib/time";

export const DIAS_PARA_MARCAR = 90;

export type ClienteConhecido = { clientId: string | null; nome: string; telefone: string | null };

export type Conflito = {
  type: "APPOINTMENT" | "BREAK" | "OUTSIDE_HOURS";
  start?: string | null;
  duration_minutes?: number | null;
  client_name?: string | null;
};

export type Marcacao = {
  clientId?: string | null;
  nome: string;
  telefone?: string;
  serviceItemIds: string[];
  desiredTime: string;
  /** DEC-313: quanto a fila espera o agendado depois da hora (0 a 180; o Backend usa 30 sem o campo). */
  toleranciaMin?: number;
  confirmarConflito?: boolean;
};

/** DEC-313: as tolerancias que o profissional escolhe ao marcar. */
export const TOLERANCIAS = [0, 15, 30, 60] as const;
export const TOLERANCIA_PADRAO = 30;

/** Mascara "DD/MM". */
export function maskDiaMes(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}/${d.slice(2)}`;
}

export type Quando = { iso: string } | { erro: string };

/**
 * "DD/MM" + "HH:MM" no relogio do aparelho -> instante ISO. Sem o ano: vale a
 * proxima vez que a data acontece (dezembro marca janeiro).
 */
export function montarHorario(diaMes: string, hora: string, agora: Date = new Date()): Quando {
  const m = /^(\d{2})\/(\d{2})$/.exec(diaMes);
  if (!m) return { erro: "Informe o dia como DD/MM." };
  if (!isValidTime(hora)) return { erro: "Informe a hora como HH:MM." };
  const [dia, mes] = [Number(m[1]), Number(m[2])];
  const [h, min] = hora.split(":").map(Number);
  const noAno = (ano: number) => new Date(ano, mes - 1, dia, h, min);
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  let quando = noAno(agora.getFullYear());
  if (quando < hoje) quando = noAno(agora.getFullYear() + 1);
  if (quando.getDate() !== dia || quando.getMonth() !== mes - 1) return { erro: "Essa data não existe." };
  if (quando <= agora) return { erro: "Esse horário já passou." };
  const limite = new Date(agora);
  limite.setDate(limite.getDate() + DIAS_PARA_MARCAR);
  if (quando > limite) return { erro: `Dá para marcar até ${DIAS_PARA_MARCAR} dias à frente.` };
  return { iso: quando.toISOString() };
}

export async function marcarHorario(m: Marcacao): Promise<void> {
  const telefone = m.telefone?.trim();
  await api.post("/attendances/intentions/professional/me", {
    // quem tem app vai pelo id; sem app, pelo nome (e o telefone, se houver)
    ...(m.clientId
      ? { client_id: m.clientId }
      : { client_name: m.nome.trim(), ...(telefone ? { client_phone: telefone } : {}) }),
    serviceItemIds: m.serviceItemIds,
    desiredTime: m.desiredTime,
    ...(m.toleranciaMin != null ? { tolerance_minutes: m.toleranciaMin } : {}),
    ...(m.confirmarConflito ? { confirm_conflict: true } : {}),
  });
}

export async function cancelarHorario(id: string): Promise<void> {
  await api.delete(`/attendances/intentions/professional/me/${id}`);
}

export async function buscarClientesConhecidos(): Promise<ClienteConhecido[]> {
  const { data } = await api.get("/attendances/intentions/professional/me/clients");
  return (Array.isArray(data) ? data : []).map((c: any) => ({
    clientId: c.client_id ?? null,
    nome: c.client_name ?? "",
    telefone: c.client_phone ?? null,
  }));
}

/** Os nomes que casam com o digitado (sem acento nem caixa), no maximo 4. */
export function sugestoes(todos: ClienteConhecido[], texto: string): ClienteConhecido[] {
  const limpar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const alvo = limpar(texto);
  if (!alvo) return [];
  return todos.filter((c) => limpar(c.nome).includes(alvo)).slice(0, 4);
}

/** Os conflitos do 409 AGENDA_CONFLICT, ou null se o erro for outro. */
export function conflitosDoErro(erro: any): Conflito[] | null {
  const data = erro?.response?.data;
  return data?.code === "AGENDA_CONFLICT" ? (data.conflicts ?? []) : null;
}

export function textoDoConflito(conflitos: Conflito[]): string {
  const linhas = conflitos.map((c) => {
    if (c.type === "BREAK") return "Cai em um intervalo seu.";
    if (c.type === "OUTSIDE_HOURS") return "Fica fora do horário de atendimento.";
    const inicio = new Date(c.start ?? "");
    const hora = Number.isNaN(inicio.getTime())
      ? ""
      : ` às ${String(inicio.getHours()).padStart(2, "0")}:${String(inicio.getMinutes()).padStart(2, "0")}`;
    return `Já há ${c.client_name ?? "um cliente"}${hora}.`;
  });
  return linhas.join("\n") || "Há um conflito neste horário.";
}

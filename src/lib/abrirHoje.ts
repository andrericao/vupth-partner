import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { isValidTime, parseApiTime } from "@lib/time";
import type { StatusKey } from "@lib/workStatus";

// abrir-loja-em-dia-fechado (DEC-473 e 476): abrir num dia fechado pede confirmação e o horário
// de hoje. Vale só hoje; o Backend abre a fila e a agenda, ou só a agenda, conforme o modo.

export type ModoDoProfissional = "QUEUE" | "AGENDA_ONLY";
export type Faixa = { de: string; ate: string };
export type DiaDeHoje = { fechado: boolean; horario: Faixa | null; almoco: Faixa | null; jantar: Faixa | null };

// Loja 24 h vem com abertura igual ao fechamento, que a tela recusa: sem "Repetir", em vez de levar a um erro.
const faixa = (de: unknown, ate: unknown): Faixa | null => {
  const a = parseApiTime(de as string | null);
  const b = parseApiTime(ate as string | null);
  return a && b && a !== b ? { de: a, ate: b } : null;
};

/** GET /professional/me/hours/today: se hoje é dia fechado e o que dá para repetir. */
export async function buscarHoje(): Promise<DiaDeHoje> {
  const { data } = await api.get("/professional/me/hours/today");
  return {
    fechado: data?.closed_today === true,
    horario: faixa(data?.last_hours?.opens, data?.last_hours?.closes),
    almoco: faixa(data?.last_lunch?.start, data?.last_lunch?.end),
    jantar: faixa(data?.last_dinner?.start, data?.last_dinner?.end),
  };
}

/** GET /establishment/{id}/hours/today (DEC-487): o mesmo, para o dono da loja; sem refeições. */
export async function buscarHojeDaLoja(id: string): Promise<DiaDeHoje> {
  const { data } = await api.get(`/establishment/${id}/hours/today`);
  return {
    fechado: data?.closed_today === true,
    horario: faixa(data?.last_hours?.opens, data?.last_hours?.closes),
    almoco: null,
    jantar: null,
  };
}

/** O dono define o horário de hoje. Devolve se a loja está aberta: sem ninguém trabalhando, não abre. */
export async function definirHojeDaLoja(id: string, horario: Faixa): Promise<boolean> {
  const { data } = await api.post(`/establishment/${id}/hours/today`, { opens: horario.de, closes: horario.ate });
  return data?.open_status === "OPEN";
}

export type PedidoDeHoje = { horario: Faixa; almoco: Faixa | null; jantar: Faixa | null };

/** O corpo do POST /professional/me/hours/today. */
export function corpoDeHoje({ horario, almoco, jantar }: PedidoDeHoje) {
  const refeicao = (f: Faixa | null) => (f ? { start: f.de, end: f.ate } : null);
  return { opens: horario.de, closes: horario.ate, lunch: refeicao(almoco), dinner: refeicao(jantar) };
}

const completa = (f: Faixa) => isValidTime(f.de) && isValidTime(f.ate);

/** A loja que fecha depois da meia-noite: a hora de fechar vem antes da de abrir. */
export function fechaAmanha(horario: Faixa): boolean {
  return completa(horario) && horario.ate < horario.de;
}

/**
 * Dá para abrir? `erro` é o que a tela mostra; campo ainda incompleto só trava o botão. O dia pode
 * virar a meia-noite (18:00 às 02:00): a hora menor que a de abrir é da madrugada seguinte.
 */
export function conferirHoje({ horario, almoco, jantar }: PedidoDeHoje): { pronto: boolean; erro: string | null } {
  const abre = completa(horario);
  if (abre && horario.ate === horario.de) {
    return { pronto: false, erro: "A abertura e o fechamento não podem ser iguais." };
  }
  // "0"/"1" na frente: compara como texto, com a madrugada depois do resto do dia.
  const n = (hora: string) => (abre && hora < horario.de ? "1" : "0") + hora;
  let pronto = abre;
  for (const [nome, f] of [["almoço", almoco], ["jantar", jantar]] as const) {
    if (!f) continue;
    if (!completa(f)) {
      pronto = false;
      continue;
    }
    if (f.ate === f.de || (abre && (n(f.ate) <= n(f.de) || n(f.ate) > n(horario.ate)))) {
      return { pronto: false, erro: `O ${nome} precisa caber no horário de funcionamento.` };
    }
  }
  if (abre && almoco && jantar && completa(almoco) && completa(jantar)) {
    if (n(almoco.de) < n(jantar.ate) && n(jantar.de) < n(almoco.ate)) {
      return { pronto: false, erro: "O almoço e o jantar não podem se cruzar." };
    }
  }
  return { pronto, erro: null };
}

/** O aviso segue o modo do profissional; o app não pergunta mais "agenda ou fila" (DEC-473). */
export function mensagemDoDiaFechado(modo: ModoDoProfissional): string {
  return modo === "AGENDA_ONLY"
    ? "Se você abrir, os clientes poderão agendar para hoje."
    : "Se você abrir, os clientes poderão entrar na fila e agendar para hoje.";
}

/**
 * Antes de sair de "Fora" para "Trabalhando". `seguir`: hoje é dia normal; `abrir`: ele quer abrir o
 * dia fechado, e a tela leva a "Horário de hoje"; `parar`: "Agora não", e ele continua Fora.
 * Sem a resposta do Backend (rota ainda fora do ar, rede) segue como antes: o servidor decide.
 */
export async function antesDeTrabalhar(
  atual: StatusKey | null,
  modo: ModoDoProfissional,
  { buscar = buscarHoje, perguntar = confirmar }: { buscar?: typeof buscarHoje; perguntar?: typeof confirmar } = {}
): Promise<"seguir" | "abrir" | "parar"> {
  if (atual !== "indisponivel") return "seguir";
  const hoje = await buscar().catch(() => null);
  if (!hoje?.fechado) return "seguir";
  const abrir = await perguntar({
    titulo: "Hoje é dia fechado",
    mensagem: mensagemDoDiaFechado(modo),
    confirmar: "Abrir hoje",
    cancelar: "Agora não",
    tipo: "atencao",
  });
  return abrir ? "abrir" : "parar";
}

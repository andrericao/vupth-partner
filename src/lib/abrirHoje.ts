import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { isValidTime, parseApiTime } from "@lib/time";
import type { StatusKey } from "@lib/workStatus";

// abrir-loja-em-dia-fechado (DEC-473 e 476): abrir num dia fechado pede confirmação e o horário
// de hoje. Vale só hoje; o Backend abre a fila e a agenda, ou só a agenda, conforme o modo.

export type ModoDoProfissional = "QUEUE" | "AGENDA_ONLY";
export type Faixa = { de: string; ate: string };
export type DiaDeHoje = { fechado: boolean; horario: Faixa | null; almoco: Faixa | null; jantar: Faixa | null };

const faixa = (de: unknown, ate: unknown): Faixa | null => {
  const a = parseApiTime(de as string | null);
  const b = parseApiTime(ate as string | null);
  return a && b ? { de: a, ate: b } : null;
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

export type PedidoDeHoje = { horario: Faixa; almoco: Faixa | null; jantar: Faixa | null };

/** O corpo do POST /professional/me/hours/today. */
export function corpoDeHoje({ horario, almoco, jantar }: PedidoDeHoje) {
  const refeicao = (f: Faixa | null) => (f ? { start: f.de, end: f.ate } : null);
  return { opens: horario.de, closes: horario.ate, lunch: refeicao(almoco), dinner: refeicao(jantar) };
}

const completa = (f: Faixa) => isValidTime(f.de) && isValidTime(f.ate);

/** Dá para abrir? `erro` é o que a tela mostra; campo ainda incompleto só trava o botão. */
export function conferirHoje({ horario, almoco, jantar }: PedidoDeHoje): { pronto: boolean; erro: string | null } {
  let pronto = completa(horario);
  if (pronto && horario.ate <= horario.de) {
    return { pronto: false, erro: "O fechamento precisa ser depois da abertura." };
  }
  for (const [nome, f] of [["almoço", almoco], ["jantar", jantar]] as const) {
    if (!f) continue;
    if (!completa(f)) {
      pronto = false;
      continue;
    }
    const fora = completa(horario) && (f.de < horario.de || f.ate > horario.ate);
    if (f.ate <= f.de || fora) return { pronto: false, erro: `O ${nome} precisa caber no horário de funcionamento.` };
  }
  if (almoco && jantar && completa(almoco) && completa(jantar) && almoco.de < jantar.ate && jantar.de < almoco.ate) {
    return { pronto: false, erro: "O almoço e o jantar não podem se cruzar." };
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

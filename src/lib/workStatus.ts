import type { NomeDeCor } from "@theme/tema";

// Status de trabalho do profissional. Ficava espalhado dentro da tela de
// "Opcoes da fila"; virou modulo quando a PILULA do cabecalho passou a mostrar
// e trocar o mesmo estado (DS3) — duas telas mexendo no mesmo semaforo com
// duas copias das regras e como o app ganha dois verdes diferentes.
export type StatusKey = "trabalhando" | "intervalo" | "indisponivel";
export type WorkStatus = "WORKING" | "ON_BREAK" | "OFF";

export const WORK_TO_KEY: Record<WorkStatus, StatusKey> = {
  WORKING: "trabalhando",
  ON_BREAK: "intervalo",
  OFF: "indisponivel",
};

export const KEY_TO_WORK: Record<StatusKey, WorkStatus> = {
  trabalhando: "WORKING",
  intervalo: "ON_BREAK",
  indisponivel: "OFF",
};

// Semaforo (Andre 2026-07-23): verde trabalhando, ambar intervalo, vermelho
// fora. As tres combinacoes de fundo+texto passam no minimo AA — ver o teste.
//
// `cor` alimenta o PONTO das listas, onde antes havia 🟢🟡🔴. Emoji nao e
// elemento de interface: ele nao herda a paleta, muda de desenho em cada
// sistema e nao escala com o texto. Aqui o proprio semaforo ja E a cor — nao
// precisa nem de icone, so do ponto.
//
// `cor` e o NOME da cor do tema (`useTema().cores[cor]`), nao um hex: o ponto
// e um style, que nao resolve classe, e um hex fixo ficaria o mesmo no escuro.
// Intervalo e o `pessego` (a cor), nao o `warning` (que no escuro e o fundo).
// Texto sobre cada fundo e o par `on*` dele.
export const STATUS_META: Record<
  StatusKey,
  { label: string; bg: string; texto: string; cor: NomeDeCor }
> = {
  trabalhando: {
    label: "Trabalhando",
    bg: "bg-vupth-green",
    texto: "text-vupth-onGreen",
    cor: "green",
  },
  intervalo: {
    label: "Intervalo",
    bg: "bg-vupth-warning",
    texto: "text-vupth-onAccentPeach",
    cor: "pessego",
  },
  indisponivel: {
    label: "Fora",
    bg: "bg-vupth-danger",
    texto: "text-vupth-onDanger",
    cor: "danger",
  },
};

export const STATUS_ORDEM: StatusKey[] = ["trabalhando", "intervalo", "indisponivel"];

/**
 * O status do profissional na tela (DEC-344, André 12/12: profissional
 * recém-criado nasce "Fora"). Antes, a Fila e as Opções da fila tratavam o
 * `work_status` vazio como "Trabalhando": o profissional novo via a fila
 * fechada e "Trabalhando" ao mesmo tempo.
 * - perfil ainda não chegou (`undefined`/`null`) => `null`: não inventar um
 *   valor num recarregamento frio (ver QueueOptions);
 * - perfil chegou sem `work_status` => "Fora".
 */
export function statusDoProfissional(
  professional: { work_status?: WorkStatus | null } | null | undefined
): StatusKey | null {
  if (!professional) return null;
  const ws = professional.work_status;
  return ws && ws in WORK_TO_KEY ? WORK_TO_KEY[ws] : "indisponivel";
}

/**
 * loja-de-um-sem-aviso (DEC-602): numa loja de um so profissional, "o primeiro" e "o ultimo" sao sempre
 * ele. A lista da fila traz todos com servico, tambem quem esta Fora. Sem a lista, nao da para afirmar.
 */
export function soEuNaLoja(profissionais: { id: string }[] | null | undefined, meuId: string | null | undefined): boolean {
  return !!profissionais && !!meuId && !profissionais.some((p) => p.id !== meuId);
}

/**
 * A loja e DERIVADA do status de quem trabalha nela (decisao do Andre em
 * 2026-07-24): o primeiro a comecar acende, o ultimo a sair apaga. Ninguem
 * abre nem fecha na mao — entao o app so pode AVISAR, comparando o
 * `open_status` antes e depois. Adivinhar quem e o ultimo daria errado.
 */
export function avisoDeLoja(
  next: StatusKey,
  abertaAntes: boolean,
  abertaDepois: boolean,
  sozinho = false
): { titulo: string; texto: string } | null {
  if (sozinho) return null;
  if (!abertaAntes && abertaDepois && next === "trabalhando") {
    return {
      titulo: "Loja aberta",
      texto:
        "Você foi o primeiro a começar — a loja agora aparece para os clientes e recebe a fila.",
    };
  }
  if (abertaAntes && !abertaDepois) {
    return {
      titulo: "Loja fechada",
      texto: "Você era o último em atividade — a loja foi fechada para os clientes.",
    };
  }
  return null;
}

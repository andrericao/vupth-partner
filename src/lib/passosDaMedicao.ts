import { medir, type DadosDoEvento } from "@lib/medicao";

// posthog-no-app (DEC-490 e 501): traduz o que o app ja sabe para as opcoes fechadas de cada passo.

type Vinculado = { id: string; establishment_id: string | null };

/** `abriu_o_app`: ROLE_OWNER e OWNER valem o mesmo. */
export function perfilDaMedicao(roles: string[]): DadosDoEvento<"abriu_o_app">["perfil"] {
  const tem = (papel: string) => roles.some((r) => r === papel || r === `ROLE_${papel}`);
  if (tem("OWNER")) return tem("PROFESSIONAL") ? "os_dois" : "dono";
  return tem("PROFESSIONAL") ? "profissional" : "nenhum";
}

// O convite aceito so aparece como vinculo na releitura do perfil; ate la, fica anotado aqui.
let conviteAceito = false;
export function anotarConviteAceito(): void {
  conviteAceito = true;
}

/** Quem estava sem loja apareceu com uma. Sem o "antes" (login, aparelho novo) nao da para saber: nada sai. */
export function medirVinculo(antes: Vinculado | null, depois: Vinculado): void {
  if (!antes || antes.id !== depois.id || antes.establishment_id || !depois.establishment_id) return;
  void medir("entrou_na_loja", { caminho: conviteAceito ? "convite" : "pedido" });
  conviteAceito = false;
}

/** So Fora -> Trabalhando: voltar do intervalo nao e comecar. */
export function medirComeco(
  antes: { work_status?: string | null; operation_mode?: string | null } | null,
  dia_fechado: "sim" | "nao"
): void {
  if (antes?.work_status === "WORKING" || antes?.work_status === "ON_BREAK") return;
  void medir("comecou_a_trabalhar", { modo: antes?.operation_mode === "AGENDA_ONLY" ? "so_agenda" : "fila", dia_fechado });
}

const RECUSAS: Record<string, DadosDoEvento<"tentou_abrir_a_loja">["resultado"]> = {
  ESTABLISHMENT_NOBODY_WORKING: "ninguem_trabalhando",
  ESTABLISHMENT_NOT_READY: "falta_servico",
  ESTABLISHMENT_HOURS_REQUIRED: "falta_horario",
};

/** A resposta ao botao do dono. Sem resposta do servidor (rede), nada sai. */
export function medirAbertura(erro?: any): void {
  if (erro && !erro.response) return;
  const resultado = erro ? (RECUSAS[erro.response.data?.code] ?? "outro") : "abriu";
  void medir("tentou_abrir_a_loja", { resultado });
}

export function medirAgendaLiberada(dias: number): void {
  if (dias > 0) void medir("liberou_a_agenda", { dias: dias === 1 ? "1" : dias <= 7 ? "2_a_7" : "mais_de_7" });
}

/** `targetTime` e o horario que o cliente escolheu; nulo em quem entrou na fila. */
export function origemDoAtendimento(att: {
  targetTime?: string | null;
  has_app?: boolean | null;
}): DadosDoEvento<"iniciou_atendimento">["origem"] {
  if (att.targetTime) return "agendado";
  return att.has_app === false ? "sem_app" : "app";
}

import { router } from "expo-router";
import { avisoComFechar } from "@lib/confirmar";
import { ROTA_CONTA_INCOMPLETA } from "@lib/contaIncompleta";
import { buscarGateway, CHAVE_GATEWAY, TEXTO_CPF_PENDENTE, type Gateway } from "@lib/gateway";
import { queryClient } from "@lib/queryClient";
import { capturarErro } from "@lib/sentry";
import { gravarItem, lerItem } from "@lib/armazenamentoOpcional";

/** aviso-cpf-sem-prazo (DEC-277): codigo fixo do erro, achavel com git log -S. */
export const ERRO_CPF_SEM_PRAZO = "CPF_PENDING_WITHOUT_DEADLINE";

// aviso-cpf-ao-abrir (DEC-273 corrigida, BAK 825f7af5): quem recebe dinheiro e esta sem CPF
// (cpf_pending) ve o aviso com o prazo. Nao e push. DEC-283: "Atualizar" e X.
// leitura-obrigatoria-na-virada (DEC-323/324/325): o gatilho deixa de ser abrir a loja ou a
// fila; o aviso abre na primeira abertura do app de cada dia, depois do "Li" dos termos.
// Os 7 dias contam da leitura: quem calcula e o Backend (cpf_deadline).

/**
 * O cpf_deadline e a 00:00 do dia da trava (ex.: 2026-12-07T03:00:00Z = 00:00 de 07/12 em
 * Brasilia): o ultimo dia para informar e a vespera, no fuso de quem ve (DEC-274).
 */
export function ultimoDiaDoCpf(deadline: string | null | undefined): string | null {
  if (!deadline) return null;
  const t = new Date(deadline).getTime();
  if (isNaN(t)) return null;
  const d = new Date(t - 1);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export type AvisoDoCpf = { titulo: string; mensagem: string };

/**
 * O texto do aviso ao abrir; null quando nao ha pendencia (abre direto).
 * aviso-cpf-sem-prazo (03/12): o aviso sempre mostra o prazo. Pendente sem cpf_deadline valido
 * e erro do servidor: o aviso nao abre e o erro vai ao Sentry (reportar).
 */
export function avisoCpfAoAbrir(
  gateway: Gateway | null | undefined,
  reportar: (erro: unknown) => void = capturarErro
): AvisoDoCpf | null {
  if (gateway?.cpf_pending !== true) return null;
  if (gateway.cpf_required === true) {
    return { titulo: "CPF pendente", mensagem: `${TEXTO_CPF_PENDENTE} Informe em Configurações.` };
  }
  const dia = ultimoDiaDoCpf(gateway.cpf_deadline);
  if (!dia) {
    reportar(new Error(`${ERRO_CPF_SEM_PRAZO}: cpf_pending sem cpf_deadline valido`));
    return null;
  }
  return {
    titulo: "Informe o seu CPF",
    mensagem: `Você tem até ${dia} para informar o seu CPF. Depois do prazo, ninguém mais entra na sua fila até você informar.`,
  };
}

type Deps = {
  gateway?: () => Promise<Gateway>;
  avisoImpl?: typeof avisoComFechar;
  irParaOCpf?: () => void;
  reportar?: (erro: unknown) => void;
  ler?: (chave: string) => Promise<string | null>;
  gravar?: (chave: string, valor: string) => Promise<boolean>;
  hoje?: () => Date;
};

/** O cadastro do CPF: Dados pessoais, com o campo do CPF aberto. */
function irParaOCadastroDoCpf(): void {
  router.push({ pathname: ROTA_CONTA_INCOMPLETA, params: { aviso: "cpf", editar: "cpf" } } as any);
}

export const CHAVE_DIA_DO_AVISO = "vupth.cpf.aviso-do-dia";

/** O dia local (AAAA-MM-DD) do aparelho. */
export function diaLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Sem o modulo nativo do armazem (build velho), vale tambem a memoria: uma vez por sessao.
let diaNaMemoria: string | null = null;
export function _zerarDiaNaMemoria(): void {
  diaNaMemoria = null;
}

/**
 * DEC-323/324: na primeira abertura do dia, sem CPF, o aviso com o prazo, "Atualizar" e X.
 * "Atualizar" leva ao cadastro do CPF; o X fecha. Uma vez por dia: o dia fica guardado.
 * Sem pendencia ou sem resposta do gateway, nada (e o dia nao e gasto). Devolve se mostrou.
 */
export async function avisoDoCpfDoDia(deps: Deps = {}): Promise<boolean> {
  const hoje = diaLocal((deps.hoje ?? (() => new Date()))());
  if (diaNaMemoria === hoje || (await (deps.ler ?? lerItem)(CHAVE_DIA_DO_AVISO)) === hoje) return false;
  const lerGateway = deps.gateway ?? (() => queryClient.fetchQuery({ queryKey: CHAVE_GATEWAY, queryFn: buscarGateway, staleTime: 60_000 }));
  let gateway: Gateway | null = null;
  try {
    gateway = await lerGateway();
  } catch {
    return false;
  }
  const aviso = avisoCpfAoAbrir(gateway, deps.reportar);
  if (!aviso) return false;
  diaNaMemoria = hoje;
  await (deps.gravar ?? gravarItem)(CHAVE_DIA_DO_AVISO, hoje);
  const escolha = await (deps.avisoImpl ?? avisoComFechar)({ ...aviso, acao: "Atualizar", tipo: "atencao" });
  if (escolha === "acao") (deps.irParaOCpf ?? irParaOCadastroDoCpf)();
  return true;
}

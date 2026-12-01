import { router } from "expo-router";
import { avisoComFechar } from "@lib/confirmar";
import { ROTA_CONTA_INCOMPLETA } from "@lib/contaIncompleta";
import { buscarGateway, CHAVE_GATEWAY, TEXTO_CPF_PENDENTE, type Gateway } from "@lib/gateway";
import { queryClient } from "@lib/queryClient";

// aviso-cpf-ao-abrir (DEC-273 corrigida, BAK 825f7af5): quem recebe dinheiro e esta sem CPF
// (cpf_pending) ve, ao tocar em abrir a loja ou a fila, o aviso com o prazo. Nao e push.
// DEC-283: "Atualizar" e X (sairam "Ciente" e "Agora nao"); aparece a cada abertura ate informar.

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

/** O texto do aviso ao abrir; null quando nao ha pendencia (abre direto). */
export function avisoCpfAoAbrir(gateway: Gateway | null | undefined): AvisoDoCpf | null {
  if (gateway?.cpf_pending !== true) return null;
  if (gateway.cpf_required === true) {
    return { titulo: "CPF pendente", mensagem: `${TEXTO_CPF_PENDENTE} Informe em Configurações.` };
  }
  const dia = ultimoDiaDoCpf(gateway.cpf_deadline);
  const prazo = dia ? `Você tem até ${dia} para informar o seu CPF.` : "Informe o seu CPF em Configurações.";
  return {
    titulo: "Informe o seu CPF",
    mensagem: `${prazo} Depois do prazo, ninguém mais entra na sua fila até você informar.`,
  };
}

type Deps = {
  gateway?: () => Promise<Gateway>;
  avisoImpl?: typeof avisoComFechar;
  irParaOCpf?: () => void;
};

/** O cadastro do CPF: Dados pessoais, com o campo do CPF aberto. */
function irParaOCadastroDoCpf(): void {
  router.push({ pathname: ROTA_CONTA_INCOMPLETA, params: { aviso: "cpf", editar: "cpf" } } as any);
}

/**
 * aviso-cpf-atualizar-ou-fechar (DEC-283): antes de abrir a loja ou a fila, com
 * pendencia, o aviso com o prazo, o botao "Atualizar" e um X. Os dois ABREM o
 * que a pessoa tocou (true); o "Atualizar" ainda leva ao cadastro do CPF. O
 * Voltar do Android e o X. Sem pendencia ou sem resposta do gateway, abre direto.
 * Depois do prazo a trava segue no Backend, como esta.
 */
export async function cienteDoCpf(deps: Deps = {}): Promise<boolean> {
  const ler = deps.gateway ?? (() => queryClient.fetchQuery({ queryKey: CHAVE_GATEWAY, queryFn: buscarGateway, staleTime: 60_000 }));
  let gateway: Gateway | null = null;
  try {
    gateway = await ler();
  } catch {
    return true;
  }
  const aviso = avisoCpfAoAbrir(gateway);
  if (!aviso) return true;
  const escolha = await (deps.avisoImpl ?? avisoComFechar)({ ...aviso, acao: "Atualizar", tipo: "atencao" });
  if (escolha === "acao") (deps.irParaOCpf ?? irParaOCadastroDoCpf)();
  return true;
}

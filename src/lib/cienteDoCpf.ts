import { confirmar } from "@lib/confirmar";
import { buscarGateway, CHAVE_GATEWAY, TEXTO_CPF_PENDENTE, type Gateway } from "@lib/gateway";
import { queryClient } from "@lib/queryClient";

// aviso-cpf-ao-abrir (DEC-273 corrigida, BAK 825f7af5): quem recebe dinheiro e esta sem CPF
// (cpf_pending) ve, ao tocar em abrir a loja ou a fila, o aviso com o prazo; so abre depois do
// "Ciente". Nao e push. O "Ciente" fica so no app (aparece a cada abertura ate informar o CPF).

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
  confirmarImpl?: typeof confirmar;
};

/**
 * Antes de abrir a loja ou a fila: sem pendencia, true na hora; com pendencia, o aviso e
 * true so com o "Ciente". Sem resposta do gateway, nao trava (abre como sempre).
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
  return (deps.confirmarImpl ?? confirmar)({ ...aviso, confirmar: "Ciente", cancelar: "Agora não", tipo: "atencao" });
}

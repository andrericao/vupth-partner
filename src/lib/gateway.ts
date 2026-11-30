import { api } from "@lib/api";

// pagamento-pelo-asaas-no-partner (DEC-119; Backend dea2d00): o Asaas e uma
// conexao que o Painel liga e desliga. GET /payment-gateway -> {connected, mode}
// (mode SANDBOX ou REAL, ausente quando desconectado). Conectado, o webhook
// quita o atendimento sozinho: o profissional nao pede o "Recebi". Desconectado,
// fica o fluxo de sempre. Abaixo de R$ 5,00 o Backend nao cria cobranca.
/** aviso-7-dias-banner (DEC-163, BAK 5a59cbd): enquanto o prazo de 7 dias corre; some depois. */
export type AvisoDoGateway = { opened_at?: string | null; changes_at?: string | null };
export type Gateway = {
  connected: boolean;
  mode?: "SANDBOX" | "REAL" | null;
  notice?: AvisoDoGateway | null;
  /** faixa-cpf-pendente (DEC-273): a trava do CPF ja vale (o prazo de 7 dias acabou). */
  cpf_required?: boolean;
  /** Com login: quem esta logado recebe dinheiro e esta sem CPF. */
  cpf_pending?: boolean;
  /** cpf-prazo-e-trava (BAK 825f7af5): a 00:00 do dia da trava, com Z. O ultimo dia para informar e a vespera. */
  cpf_deadline?: string | null;
};

export const CHAVE_GATEWAY = ["payment-gateway"] as const;
export const MINIMO_DA_COBRANCA = 5;

/** Sem resposta (ou backend antigo), desconectado: o fluxo de sempre. */
export async function buscarGateway(): Promise<Gateway> {
  try {
    const r = await api.get<Gateway>("/payment-gateway");
    return {
      connected: r?.data?.connected === true,
      mode: r?.data?.mode ?? null,
      notice: r?.data?.notice ?? null,
      cpf_required: r?.data?.cpf_required === true,
      cpf_pending: r?.data?.cpf_pending === true,
      cpf_deadline: r?.data?.cpf_deadline ?? null,
    };
  } catch {
    return { connected: false, mode: null, notice: null, cpf_required: false, cpf_pending: false, cpf_deadline: null };
  }
}

/** O pagamento deste valor sai pelo Asaas: o profissional nao pede o "Recebi". */
export function pagaPeloApp(gateway: Gateway | null | undefined, valor: number): boolean {
  return gateway?.connected === true && valor >= MINIMO_DA_COBRANCA;
}

/** A faixa "teste": so no sandbox, onde nao ha dinheiro de verdade. */
export function avisoDeTeste(gateway: Gateway | null | undefined): string | null {
  return gateway?.connected === true && gateway.mode === "SANDBOX" ? "Pagamento de teste, sem dinheiro de verdade." : null;
}

/**
 * aviso-7-dias-banner (DEC-163): "Pagamentos pelo app a partir de dd/MM; informe seu CPF em Configuracoes".
 * So enquanto o prazo corre (notice presente com data valida) e o profissional ainda nao informou o CPF.
 */
export function avisoDeSeteDias(gateway: Gateway | null | undefined, cpfInformado: boolean): string | null {
  if (cpfInformado) return null;
  const quando = gateway?.notice?.changes_at;
  if (!quando) return null;
  const d = new Date(quando);
  if (isNaN(d.getTime())) return null;
  const dia = String(d.getDate()).padStart(2, "0");
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  return `Pagamentos pelo app a partir de ${dia}/${mes}. Informe seu CPF em Configurações.`;
}

export const TEXTO_CPF_PENDENTE = "Mais ninguém pode entrar na sua fila até você informar o CPF.";

/**
 * faixa-cpf-pendente (DEC-273, BAK 825f7af5): passado o prazo, sem CPF, ninguem mais entra na
 * fila (quem entrou antes e atendido) e a loja do dono some da lista. A faixa aparece com a loja marcada CPF_PENDING ou com a
 * trava valendo para quem esta logado (cpf_required e cpf_pending). Antes do prazo quem fala e o
 * aviso dos 7 dias; os dois nunca aparecem juntos.
 */
export function cpfPendente(gateway: Gateway | null | undefined, hiddenReason?: string | null): boolean {
  if (hiddenReason === "CPF_PENDING") return true;
  return gateway?.cpf_required === true && gateway?.cpf_pending === true;
}

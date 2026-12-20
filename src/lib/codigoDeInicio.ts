// codigo-de-inicio (DEC-303, contrato do Backend de 10/12, PRs #146 e #147).
// O cliente com app mostra um codigo de 3 digitos; o profissional digita para
// iniciar. Sem o celular do cliente: "Iniciar sem código", sem motivo (DEC-441): o
// cliente e avisado e confirma ou contesta. Cliente sem app: inicia sem corpo, como antes.
import { getApiErrorMessage } from "@lib/api";

export type CorpoDoInicio = { code: string } | typeof SEM_CODIGO | undefined;

// DEC-441: o profissional nao da motivo. O without_code_reason fixo e so a ponte com o Backend que
// ainda o exige (422 START_CODE_REQUIRED); sai quando a versao sem motivo estiver em producao.
export const SEM_CODIGO = { without_code: true, without_code_reason: "Sem código" } as const;

export function soDigitos(texto: string): string {
  return texto.replace(/\D/g, "").slice(0, 3);
}

export function codigoValido(codigo: string): boolean {
  return /^\d{3}$/.test(codigo);
}

export type ErroDoInicio = {
  mensagem: string;
  /** 5 erros: so sobra "Iniciar sem código". */
  travado: boolean;
  /** O cliente tem app: precisa do codigo, ou de iniciar sem ele. */
  exigeCodigo: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** " (14:30)", ou nada quando o servidor nao diz a hora. */
function horaMarcada(data: any): string {
  const d = data?.available_at ? new Date(data.available_at) : null;
  return d && !Number.isNaN(d.getTime()) ? ` (${pad(d.getHours())}:${pad(d.getMinutes())})` : "";
}

export function lerErroDoInicio(error: any): ErroDoInicio {
  const data = error?.response?.data;
  const code = data?.code;
  if (code === "START_CODE_INVALID") {
    return { mensagem: data?.message || "Código errado. Confira com o cliente.", travado: false, exigeCodigo: true };
  }
  if (code === "START_CODE_LOCKED") {
    return {
      mensagem: "O código errou 5 vezes e foi bloqueado. Use “Iniciar sem código”.",
      travado: true,
      exigeCodigo: true,
    };
  }
  if (code === "START_CODE_REQUIRED") {
    return {
      mensagem: "Este cliente tem o app: peça o código ou inicie sem código.",
      travado: false,
      exigeCodigo: true,
    };
  }
  if (code === "START_BEFORE_APPOINTMENT") {
    return {
      mensagem: `Ainda não é a hora marcada${horaMarcada(data)}. Com o código de atendimento, dá para começar antes.`,
      travado: false,
      exigeCodigo: true,
    };
  }
  return { mensagem: getApiErrorMessage(error, "Não foi possível iniciar."), travado: false, exigeCodigo: false };
}

/** A resposta do cliente ao inicio sem codigo (WS START_CONFIRMED / START_CONTESTED). */
export function avisoDaResposta(tipo: string | null | undefined): { titulo: string; mensagem: string } | null {
  if (tipo === "START_CONFIRMED") {
    return { titulo: "Início confirmado", mensagem: "O cliente confirmou o início sem código." };
  }
  if (tipo === "START_CONTESTED") {
    return {
      titulo: "Início contestado",
      mensagem: "O cliente disse que não foi ele. Cupom, bonificação e prêmio deste atendimento não valem.",
    };
  }
  return null;
}

/**
 * Pedir o codigo? So com a obrigatoriedade ligada (DEC-375) e quando o cliente pode ter o app;
 * has_app ausente (Backend antigo) = pede.
 */
export function pedeCodigo(att: { has_app?: boolean | null }, ligado: boolean): boolean {
  return ligado && att.has_app !== false;
}

/**
 * Inicia o atendimento: direto, ou pelo codigo quando ele e pedido. true = iniciou.
 * A chave fica ate 5 min no cache: se o servidor ja exige o codigo (START_CODE_REQUIRED), o app
 * pede na hora, em vez de mostrar um erro sem saida.
 */
export async function iniciarAtendimento(opcoes: {
  att: { has_app?: boolean | null };
  ligado: boolean;
  iniciar: () => Promise<unknown>;
  pedirCodigo: () => Promise<boolean>;
}): Promise<boolean> {
  const { att, ligado, iniciar, pedirCodigo } = opcoes;
  if (pedeCodigo(att, ligado)) return pedirCodigo();
  try {
    await iniciar();
    return true;
  } catch (error: any) {
    const data = error?.response?.data;
    if (data?.code === "START_CODE_REQUIRED") return pedirCodigo();
    if (data?.code === "START_BEFORE_APPOINTMENT" && !ligado) {
      // A mensagem do servidor manda pedir o codigo, que esta escondido.
      const message = `Ainda não é a hora marcada${horaMarcada(data)}. Inicie quando chegar a hora.`;
      throw { response: { status: error.response.status, data: { message } } };
    }
    throw error;
  }
}

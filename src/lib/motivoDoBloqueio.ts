// atendimento-travado (Andre, 20/12): o card ficou na tela com R$ 0,00, sem finalizar nem pausar, e o app
// nao dizia por que. Quando o servidor recusa, o aviso diz o motivo e o codigo fixo (DEC-277).
import { getApiErrorMessage } from "@lib/api";

const TITULO = {
  finalizar: "Não deu para finalizar",
  pausar: "Não deu para pausar",
  retomar: "Não deu para retomar",
  agir: "Não deu para deixar agindo",
  revisar: "Não deu para pausar",
  "alterar-tempo": "Não deu para alterar o tempo",
  "comecar-finalizacao": "Não deu para começar a finalização",
} as const;

export type AcaoDoAtendimento = keyof typeof TITULO;

export type Bloqueio = {
  titulo: string;
  mensagem: string;
  /** Nao esta mais em curso no servidor: a copia local sai da tela. */
  encerrado: boolean;
};

/**
 * `statusNoServidor`: o status deste atendimento na fila recem-carregada; `null` = a fila nao o traz em
 * atendimento; `undefined` = nao deu para recarregar (ai nada e apagado).
 * Usa o codigo do erro e a fila, nunca o texto do servidor, que e tecnico e em ingles.
 */
export function motivoDoBloqueio(
  error: any,
  acao: AcaoDoAtendimento,
  statusNoServidor: string | null | undefined
): Bloqueio {
  const code = error?.response?.data?.code;
  const recusado = code === "ATTENDANCE_INVALID_STATUS" || code === "ATTENDANCE_NOT_FOUND";
  const encerrado = recusado && statusNoServidor === null;

  let motivo = getApiErrorMessage(error, "Tente de novo em instantes.");
  if (encerrado) motivo = "Este atendimento já foi encerrado.";
  else if (code === "ATTENDANCE_INVALID_STATUS" && statusNoServidor === "PAUSED") motivo = "Este atendimento está pausado.";
  else if (code === "ATTENDANCE_INVALID_STATUS" && statusNoServidor === "IN_PROGRESS") motivo = "Este atendimento já está em andamento.";
  else if (code === "ATTENDANCE_INVALID_STATUS" && statusNoServidor === "PROCESSING") motivo = "Este cliente já está agindo.";

  return {
    titulo: TITULO[acao],
    mensagem: code ? `${motivo}\n\nCódigo: ${code}` : motivo,
    encerrado,
  };
}

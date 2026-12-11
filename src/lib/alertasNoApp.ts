// modal-antes-de-push (DEC-305, contrato do BAK-17): com o app aberto, o aviso
// chega por /user/queue/alerts e vira modal; o app manda o recibo e o servidor
// nao gasta push. Sem recibo em 10 s, o mesmo aviso sai por push: o app ignora
// o push repetido (mesmo type e mesmo atendimento) logo depois do modal.

export const DESTINO_ALERTAS = "/user/queue/alerts";
export const DESTINO_RECIBO = "/app/alerts/ack";
/** Quanto tempo um push repetido do aviso ja mostrado e ignorado. */
export const JANELA_DO_REPETIDO_MS = 2 * 60 * 1000;

export type AlertaNoApp = { id: string; title: string; body: string; data: Record<string, any> };

/** O corpo da mensagem STOMP -> o aviso; null se nao der para ler. */
export function lerAlerta(corpo: string): AlertaNoApp | null {
  try {
    const m = JSON.parse(corpo);
    if (!m || typeof m.id !== "string" || !m.id) return null;
    return {
      id: m.id,
      title: typeof m.title === "string" ? m.title : "",
      body: typeof m.body === "string" ? m.body : "",
      data: m.data && typeof m.data === "object" ? m.data : {},
    };
  } catch {
    return null;
  }
}

/** O corpo do recibo: {"id": "<id>"}. */
export function corpoDoRecibo(id: string): string {
  return JSON.stringify({ id });
}

/** type + atendimento: o que identifica o mesmo aviso no push. */
export function chaveDoAviso(data: any): string | null {
  const type = data?.type;
  if (typeof type !== "string" || !type) return null;
  const atendimento = typeof data?.attendanceId === "string" ? data.attendanceId : "";
  return `${type}|${atendimento}`;
}

const mostrados = new Map<string, number>();

export function marcarMostrado(data: any, agora: number = Date.now()): void {
  const chave = chaveDoAviso(data);
  if (chave) mostrados.set(chave, agora);
}

/** O push e repeticao de um aviso que o modal ja mostrou ha pouco? */
export function jaMostrado(data: any, agora: number = Date.now()): boolean {
  const chave = chaveDoAviso(data);
  if (!chave) return false;
  const quando = mostrados.get(chave);
  if (quando === undefined) return false;
  if (agora - quando > JANELA_DO_REPETIDO_MS) {
    mostrados.delete(chave);
    return false;
  }
  return true;
}

/** Teste: esquece os avisos mostrados. */
export function esquecerMostrados(): void {
  mostrados.clear();
}

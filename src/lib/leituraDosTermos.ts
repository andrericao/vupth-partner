import { api } from "@lib/api";

// leitura-obrigatoria-na-virada (PAR-19, DEC-323, André 11/12): ligado o gateway de
// pagamento, o dono e o profissional leem os Termos e a Privacidade atualizados antes
// de usar o app ("no estilo do Google": so "Li" ou voltar, sem como escapar).
// Contrato (desempate do orquestrador, 11/12): GET/POST /profile/me/terms-reading.
// O texto mora no app (TermosEPrivacidade.tsx, copia do Suporte); o Backend guarda
// quem leu qual versao e diz se a leitura e exigida (gateway ligado + versao nao lida).

/** A versao do texto que o app mostra. Muda junto com o texto do Suporte (VERSAO_DO_TEXTO). */
export const VERSAO_DOS_TERMOS = "2026-11-15";

/** O app ficou com o texto velho: o Backend exige outra versao (pede OTA). */
export const ERRO_VERSAO_VELHA = "TERMS_VERSION_OUTDATED";

export type LeituraDosTermos = {
  version: string;
  required: boolean;
  read_at?: string | null;
};

export const CHAVE_LEITURA = ["terms-reading"] as const;

/** Sem a rota no servidor (404) ou sem resposta util: nada a ler. */
export async function buscarLeitura(): Promise<LeituraDosTermos | null> {
  try {
    const { data } = await api.get<LeituraDosTermos>("/profile/me/terms-reading");
    return data ?? null;
  } catch (e: any) {
    if (e?.response?.status === 404) return null;
    throw e;
  }
}

export async function registrarLeitura(version: string = VERSAO_DOS_TERMOS): Promise<void> {
  await api.post("/profile/me/terms-reading", { version });
}

/** A tela sem saida aparece so quando o servidor exige a leitura. */
export function precisaLer(l?: LeituraDosTermos | null): boolean {
  return !!l && l.required === true;
}

/** O 409 de versao: o texto do app e mais velho que o exigido. */
export function ehVersaoVelha(e: any): boolean {
  return e?.response?.status === 409 && e?.response?.data?.code === ERRO_VERSAO_VELHA;
}

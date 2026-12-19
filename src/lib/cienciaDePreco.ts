import { api } from "@lib/api";

// aviso-de-preco-7-dias (DEC-414, no lugar da DEC-100; Backend #193): o preco que o cliente ve e
// recalculado sobre o que o profissional quer receber. So quem tem algum preco que muda recebe o
// aviso, com a data X (7 dias). Ate la vale o de hoje; nela o novo entra sozinho, se ele nao mudou o
// servico antes. Nada bloqueia a loja nem a fila.
export type MudancaDePreco = {
  service_id: string;
  name: string;
  old_price: number;
  new_price: number;
  pro_receives: number;
  applies_at?: string | null;
};

export type PoliticaDePreco = {
  /** 0 quando o aviso veio da conta ativa; volta igual no ack. */
  version: string | number;
  summary?: string | null;
  acknowledged: boolean;
  noticed_at?: string | null;
  /** A data X. */
  deadline_at?: string | null;
  changes: MudancaDePreco[];
};

export const CHAVE_POLITICA = ["price-policy"] as const;

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export async function buscarPolitica(): Promise<PoliticaDePreco | null> {
  try {
    const { data } = await api.get("/professional/me/price-policy");
    if (!data) return null;
    const changes = (Array.isArray(data.changes) ? data.changes : []).map((c: MudancaDePreco) => ({
      ...c,
      old_price: num(c.old_price),
      new_price: num(c.new_price),
      pro_receives: num(c.pro_receives),
    }));
    return { ...data, changes };
  } catch (e: any) {
    // Sem politica publicada (404) nao e erro para o profissional.
    if (e?.response?.status === 404) return null;
    throw e;
  }
}

/** So registra que ele leu; o preco novo entra na data X do mesmo jeito. */
export async function darCiencia(version: PoliticaDePreco["version"]): Promise<void> {
  await api.post("/professional/me/price-policy/ack", { version });
}

/** A faixa da Fila: algum preco vai mudar e ele ainda nao leu o aviso. */
export function temAvisoDePreco(p?: PoliticaDePreco | null): boolean {
  return !!p && !p.acknowledged && p.changes.length > 0;
}

/** "25/12", no horario do aparelho; vazio sem data. */
export function diaDaMudanca(iso?: string | null): string {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** "Seus preços mudam em 25/12" (sem data: "Seus preços vão mudar"). */
export function tituloDoAviso(p: Pick<PoliticaDePreco, "deadline_at">): string {
  const dia = diaDaMudanca(p.deadline_at);
  return dia ? `Seus preços mudam em ${dia}` : "Seus preços vão mudar";
}

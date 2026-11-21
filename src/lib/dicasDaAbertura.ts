import { gravarItem, lerItem } from "@lib/armazenamentoOpcional";

// Dicas da abertura (DEC-230/231/232): lista em arquivo unico, so as do mockup
// aprovado pelo Andre (fontes/partner/mockups-abertura-3). So funcionalidades que
// EXISTEM no Partner; dica nova so com o OK dele. O titulo termina na palavra que
// recebe o marca-texto.
// DEC-235 (abertura-sem-punicao): durante o teste, nada de dica sobre multa, bloqueio,
// cobranca ou punicao. O Partner nao tinha nenhuma; para religar depois, uma dica
// dessas entra aqui (com o texto aprovado pelo Andre) e sai o filtro do teste.
export type DicaDaAbertura = { titulo: string; detalhe: string };

export const DICAS_DA_ABERTURA: readonly DicaDaAbertura[] = [
  { titulo: "Responda ao pedido rápido", detalhe: "o cliente nem sai da fila." },
  { titulo: "Avise o atraso", detalhe: "quem espera agradece e volta." },
  { titulo: "Veja o relatório da semana", detalhe: "antes de abrir, para prever o pico." },
  { titulo: "Mantenha seus horários certos", detalhe: "a fila só funciona com a agenda em dia." },
];

const CHAVE = "abertura.frase.indice";

/** Indice da dica de uma abertura, dado o indice guardado da anterior (ou null). */
export function proximoIndice(guardado: string | null, total = DICAS_DA_ABERTURA.length): number {
  const n = Number.parseInt(guardado ?? "", 10);
  if (!Number.isInteger(n) || n < 0) return 0;
  return (n + 1) % total;
}

/** A dica desta abertura (rotacao por abertura). Nunca lanca; sem armazem, a primeira. */
export async function dicaDestaAbertura(): Promise<DicaDaAbertura> {
  const i = proximoIndice(await lerItem(CHAVE));
  await gravarItem(CHAVE, String(i));
  return DICAS_DA_ABERTURA[i];
}

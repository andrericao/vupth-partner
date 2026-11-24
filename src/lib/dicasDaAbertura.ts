import { gravarItem, lerItem } from "@lib/armazenamentoOpcional";

// Abertura GENÉRICA (23/11): a abertura acontece antes do login, entao ela nao pode
// falar de uma tela especifica nem de um dos lados — dono, profissional e cliente veem
// a mesma frase. Ela diz o que o produto faz pelos DOIS: organiza a fila de quem atende
// e entrega a hora certa a quem e atendido.
//
// As frases de cada papel sairam daqui: as promessas do dono e do profissional vivem na
// escolha de papel (app/(auth)/index.tsx) e na tela Dicas do Vupth; as do cliente vivem
// no app do cliente. Texto novo so com o OK do Andre/Alexia.
//
// DEC-235 (abertura-sem-punicao) continua valendo: nada de multa, bloqueio ou punicao.
// `marcada` e a palavra que leva o marca-texto (sem `marcada`, a ultima).
export type DicaDaAbertura = { titulo: string; marcada?: string; detalhe?: string };

export const DICAS_DA_ABERTURA: readonly DicaDaAbertura[] = [
  // Uma linha so: a abertura e vista em ~1,3 s e a pessoa nao esta lendo. A explicacao
  // dos dois lados da fila vive na escolha de papel, onde ha uma decisao para enquadrar.
  { titulo: "Organize a fila. Chegue na hora.", marcada: "fila" },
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

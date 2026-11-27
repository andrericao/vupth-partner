import { gravarItem, lerItem } from "@lib/armazenamentoOpcional";

// A abertura acontece antes do login: dono, profissional e cliente veem as mesmas frases.
//
// As frases de cada papel sairam daqui: as promessas do dono e do profissional vivem na
// escolha de papel (app/(auth)/index.tsx) e na tela Dicas do Vupth; as do cliente vivem
// no app do cliente. Texto novo so com o OK do Andre/Alexia.
//
// DEC-235 (abertura-sem-punicao) continua valendo: nada de multa, bloqueio ou punicao.
// `marcada` e a palavra que leva o marca-texto (sem `marcada`, a ultima).
export type DicaDaAbertura = { titulo: string; marcada?: string; detalhe?: string };

// DEC-246/247 (Andre, 27/11): a lista da abertura, nesta ordem (as novas primeiro). A de
// agenda ou fila aparece DUAS vezes por volta: o Andre quer mais incidencia dela. As
// repetidas nao ficam seguidas na rotacao. O slogan (DEC-246) leva a marca em "vida".
export const DICAS_DA_ABERTURA: readonly DicaDaAbertura[] = [
  { titulo: "Opção de trabalhar com agenda e horário marcado ou fila dinâmica", marcada: "agenda" },
  { titulo: "Sem mensalidade, sem plano, sem fidelidade", marcada: "mensalidade" },
  { titulo: "Tempo sem fila. Tempo pra vida", marcada: "vida" },
  { titulo: "Opção de trabalhar com agenda e horário marcado ou fila dinâmica", marcada: "agenda" },
  { titulo: "Seu feedback é importante, nos ajude a melhorar", marcada: "feedback" },
  { titulo: "Consulte promoções em configurações", marcada: "promoções" },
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

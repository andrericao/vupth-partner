import { gravarItem, lerItem } from "@lib/armazenamentoOpcional";

// Frases da abertura (DEC-240, Andre 21/11): as frases dele, nesta ordem; so funcionalidades
// que EXISTEM no Partner. Frase nova so com o OK dele. `marcada` e a palavra que leva o
// marca-texto (sem `marcada`, a ultima). `detalhe` e opcional (a linha menor abaixo).
// DEC-235 (abertura-sem-punicao): durante o teste, nada sobre multa, bloqueio, cobranca ou
// punicao; para religar depois, uma frase dessas entra aqui (texto aprovado pelo Andre).
export type DicaDaAbertura = { titulo: string; marcada?: string; detalhe?: string };

export const DICAS_DA_ABERTURA: readonly DicaDaAbertura[] = [
  { titulo: "Escolha entre trabalhar com fila e agenda ou apenas agenda", marcada: "fila" },
  { titulo: "Seu feedback é importante, nos ajude a melhorar", marcada: "feedback" },
  { titulo: "Consulte promoções em configurações", marcada: "promoções" },
  { titulo: "Vupth, tempo de qualidade para aproveitar a vida, não para desperdiçar em filas", marcada: "qualidade" },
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

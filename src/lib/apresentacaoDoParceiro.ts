// Apresentacao de primeira abertura do parceiro: o que a pessoa ve antes de
// escolher "dono de loja" ou "profissional".
//
// As tres promessas sao as aprovadas (as mesmas de DICAS_DO_VUPTH), encurtadas
// para o tamanho de um titulo de tela. A ordem e a do valor: o que o app
// organiza (loja, equipe, agenda) -> como o dia roda (a fila) -> por que o
// cliente aparece na hora certa (o diferencial).
//
// Fonte unica: a tela nao escreve texto, ela le daqui — o teste de dominio
// prende as frases e um refactor de layout nao muda o que a pessoa le sem
// alguem perceber.
export type IdDoPassoDoParceiro = "tudo" | "fila" | "hora";

export type PassoDaApresentacao = {
  id: IdDoPassoDoParceiro;
  /** Titulo inteiro, como aparece na tela. */
  titulo: string;
  /** A palavra do titulo que leva o marca-texto. Tem de estar no titulo. */
  destaque: string;
  /** Uma frase. Sem segunda ideia: o passo seguinte existe pra isso. */
  frase: string;
  /** Rotulo do botao. O ultimo diz o que acontece ao tocar. */
  acao: string;
};

export const PASSOS_DA_APRESENTACAO: readonly PassoDaApresentacao[] = [
  {
    id: "tudo",
    titulo: "Tudo num lugar",
    destaque: "lugar",
    frase: "A loja, quem atende e os horários no mesmo lugar.",
    acao: "Continuar",
  },
  {
    id: "fila",
    titulo: "Sua fila, sua ordem",
    destaque: "ordem",
    frase: "A fila do dia, os encaixes e os agendamentos na mesma tela.",
    acao: "Continuar",
  },
  {
    id: "hora",
    // A quebra e de proposito: "O cliente chega na hora" a 34 px nao cabe em
    // uma linha de 358 e quebrava em "O cliente chega na" / "hora", separando
    // "na" de "hora" com a palavra do marca-texto orfa. Com a quebra fixa a
    // primeira linha e quem chega, a segunda e a promessa.
    titulo: "O cliente\nchega na hora",
    destaque: "hora",
    frase: "A previsão sai da sua fila e aparece no app do cliente — em vez de esperar na porta.",
    acao: "Começar",
  },
];

export const PRIMEIRO_PASSO = 0;
export const ULTIMO_PASSO = PASSOS_DA_APRESENTACAO.length - 1;

/** O passo `n`, preso entre o primeiro e o ultimo: indice fora da faixa devolve ponta, nunca `undefined`. */
export function passoDaApresentacao(n: number): PassoDaApresentacao {
  const i = Math.min(Math.max(Math.floor(n), PRIMEIRO_PASSO), ULTIMO_PASSO);
  return PASSOS_DA_APRESENTACAO[i];
}

/** O titulo em [antes, destaque, depois]. Os espacos ficam: o texto e montado como um so. */
export function partesDoTitulo(
  titulo: string,
  destaque: string
): { antes: string; destaque: string; depois: string } {
  const i = titulo.indexOf(destaque);
  // Destaque que nao esta no titulo nao pode sumir com a palavra: devolve o
  // titulo inteiro sem marca-texto, e o teste de dominio acusa a divergencia.
  if (i < 0) return { antes: titulo, destaque: "", depois: "" };
  return { antes: titulo.slice(0, i), destaque, depois: titulo.slice(i + destaque.length) };
}

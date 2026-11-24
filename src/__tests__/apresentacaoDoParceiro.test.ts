import {
  PASSOS_DA_APRESENTACAO,
  PRIMEIRO_PASSO,
  ULTIMO_PASSO,
  partesDoTitulo,
  passoDaApresentacao,
} from "@lib/apresentacaoDoParceiro";

// DEC-235 (abertura-sem-punicao): a apresentacao tambem nao fala de multa, bloqueio
// ou punicao — e a primeira coisa que a pessoa le do app.
const TEMA_PROIBIDO = /multa|bloque|cobran|cobrar|puni|penalidade/i;

// A copy da apresentacao do parceiro e a aprovada (as promessas de
// DICAS_DO_VUPTH, encurtadas para titulo). Estes testes existem para o texto
// nao mudar de carona num refactor de layout.

describe("apresentacao do parceiro — os passos", () => {
  it("sao tres passos, um assunto por tela", () => {
    expect(PASSOS_DA_APRESENTACAO).toHaveLength(3);
    expect(PASSOS_DA_APRESENTACAO.map((p) => p.id)).toEqual(["tudo", "fila", "hora"]);
  });

  it("as frases sao as aprovadas, na ordem do valor", () => {
    expect(PASSOS_DA_APRESENTACAO.map((p) => p.frase)).toEqual([
      "A loja, quem atende e os horários no mesmo lugar.",
      "A fila do dia, os encaixes e os agendamentos na mesma tela.",
      "A previsão sai da sua fila e aparece no app do cliente — em vez de esperar na porta.",
    ]);
  });

  it("cada titulo tem a palavra do marca-texto dentro de si", () => {
    for (const passo of PASSOS_DA_APRESENTACAO) {
      expect(passo.titulo).toContain(passo.destaque);
      // Uma palavra por titulo: duas marcadas anulam o destaque.
      expect(passo.destaque.split(" ")).toHaveLength(1);
    }
  });

  it("o ultimo passo diz o que acontece ao tocar; os do meio so seguem", () => {
    expect(PASSOS_DA_APRESENTACAO.map((p) => p.acao)).toEqual([
      "Continuar",
      "Continuar",
      "Começar",
    ]);
  });

  it("nenhum passo fala de multa, bloqueio, cobranca ou punicao", () => {
    for (const passo of PASSOS_DA_APRESENTACAO) {
      expect(`${passo.titulo} ${passo.frase}`).not.toMatch(TEMA_PROIBIDO);
    }
  });

  it("partesDoTitulo devolve os espacos, para o titulo ser um texto so", () => {
    expect(partesDoTitulo("Tudo num lugar", "lugar")).toEqual({
      antes: "Tudo num ",
      destaque: "lugar",
      depois: "",
    });
    expect(partesDoTitulo("O cliente\nchega na hora", "hora")).toEqual({
      antes: "O cliente\nchega na ",
      destaque: "hora",
      depois: "",
    });
    expect(partesDoTitulo("Sua fila, sua ordem", "ordem")).toEqual({
      antes: "Sua fila, sua ",
      destaque: "ordem",
      depois: "",
    });
  });

  it("destaque fora do titulo nao come a palavra: devolve o titulo inteiro", () => {
    expect(partesDoTitulo("Tudo num lugar", "inexistente")).toEqual({
      antes: "Tudo num lugar",
      destaque: "",
      depois: "",
    });
  });

  it("indice fora da faixa cai na ponta, nunca em undefined", () => {
    expect(passoDaApresentacao(-2).id).toBe(PASSOS_DA_APRESENTACAO[PRIMEIRO_PASSO].id);
    expect(passoDaApresentacao(9).id).toBe(PASSOS_DA_APRESENTACAO[ULTIMO_PASSO].id);
    expect(passoDaApresentacao(1.9).id).toBe("fila");
  });
});

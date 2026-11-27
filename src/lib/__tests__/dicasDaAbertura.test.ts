import { DICAS_DA_ABERTURA, dicaDestaAbertura, proximoIndice } from "../dicasDaAbertura";

const mem: Record<string, string> = {};
jest.mock("@lib/armazenamentoOpcional", () => ({
  lerItem: jest.fn(async (k: string) => mem[k] ?? null),
  gravarItem: jest.fn(async (k: string, v: string) => {
    mem[k] = v;
    return true;
  }),
}));

describe("dicasDaAbertura", () => {
  // Abertura GENERICA (23/11): antes do login nao se sabe o papel, entao a frase vale
  // para os dois lados e nao cita nenhuma tela. As frases de cada papel sairam daqui.
  it("e uma frase generica, que serve para quem atende e para quem e atendido", () => {
    expect(DICAS_DA_ABERTURA.map((d) => d.titulo)).toEqual(["Organize a fila. Chegue na hora."]);
  });

  it("a palavra do marca-texto e uma palavra da frase (a pontuacao fica fora)", () => {
    DICAS_DA_ABERTURA.forEach((d) => {
      expect(d.marcada).toBeTruthy();
      const semCauda = (p: string) => p.replace(/[.,!?;:…]+$/u, "");
      expect(d.titulo.split(" ").map(semCauda)).toContain(d.marcada);
    });
  });

  // abertura-sem-punicao (DEC-235): durante o teste, nenhuma dica de multa, bloqueio, cobranca ou punicao.
  it("nenhuma dica fala de multa, bloqueio, cobranca ou punicao", () => {
    DICAS_DA_ABERTURA.forEach((d) => {
      expect(`${d.titulo} ${d.detalhe ?? ""}`).not.toMatch(/multa|bloque|cobran|cobrar|puni|penal|suspens/i);
    });
  });

  it("proximoIndice gira e tolera lixo", () => {
    expect(proximoIndice(null)).toBe(0);
    expect(proximoIndice("x")).toBe(0);
    expect(proximoIndice("-3")).toBe(0);
    // Com uma frase so, qualquer indice guardado volta para a unica frase.
    expect(proximoIndice("0")).toBe(0);
    expect(proximoIndice(String(DICAS_DA_ABERTURA.length - 1))).toBe(0);
  });

  it("com uma frase so, toda abertura mostra a mesma", async () => {
    const a = await dicaDestaAbertura();
    const b = await dicaDestaAbertura();
    expect(a).toBe(DICAS_DA_ABERTURA[0]);
    expect(b).toBe(DICAS_DA_ABERTURA[0]);
  });
});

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
  // DEC-240: as frases do Andre, nesta ordem, so o texto.
  it("sao as 4 frases do Andre, na ordem dele", () => {
    expect(DICAS_DA_ABERTURA.map((d) => d.titulo)).toEqual([
      "Escolha entre trabalhar com fila e agenda ou apenas agenda",
      "Seu feedback é importante, nos ajude a melhorar",
      "Consulte promoções em configurações",
      "Vupth, tempo de qualidade para aproveitar a vida, não para desperdiçar em filas",
    ]);
  });

  it("cada frase tem a palavra do marca-texto, que e uma palavra da propria frase", () => {
    DICAS_DA_ABERTURA.forEach((d) => {
      expect(d.marcada).toBeTruthy();
      expect(d.titulo.split(" ")).toContain(d.marcada);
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
    expect(proximoIndice("0")).toBe(1);
    expect(proximoIndice(String(DICAS_DA_ABERTURA.length - 1))).toBe(0);
  });

  it("cada abertura mostra a dica seguinte", async () => {
    const a = await dicaDestaAbertura();
    const b = await dicaDestaAbertura();
    expect(a).toBe(DICAS_DA_ABERTURA[0]);
    expect(b).toBe(DICAS_DA_ABERTURA[1]);
  });
});

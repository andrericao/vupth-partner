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
  it("sao as 4 dicas do mockup aprovado, curtas e com titulo de mais de uma palavra", () => {
    expect(DICAS_DA_ABERTURA).toHaveLength(4);
    DICAS_DA_ABERTURA.forEach((d) => {
      expect(d.titulo.length + d.detalhe.length).toBeLessThanOrEqual(80);
      expect(d.titulo.split(" ").length).toBeGreaterThan(1);
    });
  });

  // abertura-sem-punicao (DEC-235): durante o teste, nenhuma dica de multa, bloqueio, cobranca ou punicao.
  it("nenhuma dica fala de multa, bloqueio, cobranca ou punicao", () => {
    DICAS_DA_ABERTURA.forEach((d) => {
      expect(`${d.titulo} ${d.detalhe}`).not.toMatch(/multa|bloque|cobran|cobrar|puni|penal|suspens/i);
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

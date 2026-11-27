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
  // DEC-246/247/248/250/251 (27/11): a lista e a ordem do Andre; a de agenda ou fila aparece duas vezes.
  it("tem as frases do Andre, nesta ordem", () => {
    const AGENDA = "Atenda por ordem de chegada e agenda, ou só com agenda";
    expect(DICAS_DA_ABERTURA.map((d) => d.titulo)).toEqual([
      AGENDA,
      "Cliente sem o app? Basta o nome, em Adicionar cliente",
      "Sem mensalidade. A taxa só vem com o atendimento",
      "Tempo sem fila. Tempo pra vida",
      AGENDA,
      "Mande seu feedback pelo Menu ou Perfil e ajude a melhorar o app",
      "Veja as promoções no Menu ou no Perfil",
    ]);
  });

  it("o slogan (DEC-246) leva a marca em vida", () => {
    expect(DICAS_DA_ABERTURA.find((d) => d.titulo.startsWith("Tempo sem fila"))?.marcada).toBe("vida");
  });

  it("as frases repetidas nao ficam seguidas na rotacao (nem da ultima para a primeira)", () => {
    const n = DICAS_DA_ABERTURA.length;
    DICAS_DA_ABERTURA.forEach((d, i) => {
      expect(DICAS_DA_ABERTURA[(i + 1) % n].titulo).not.toBe(d.titulo);
    });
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
    expect(proximoIndice("0")).toBe(1);
    expect(proximoIndice(String(DICAS_DA_ABERTURA.length - 1))).toBe(0);
  });

  it("cada abertura mostra a proxima frase", async () => {
    const a = await dicaDestaAbertura();
    const b = await dicaDestaAbertura();
    expect(a).toBe(DICAS_DA_ABERTURA[0]);
    expect(b).toBe(DICAS_DA_ABERTURA[1]);
  });
});

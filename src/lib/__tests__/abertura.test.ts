import { antesDeAbrirALoja, avisoDoDiaDefinido, NINGUEM_TRABALHANDO } from "../abertura";
import type { DiaDeHoje } from "../abrirHoje";

const dia = (fechado: boolean): DiaDeHoje => ({ fechado, horario: null, almoco: null, jantar: null });

describe("antesDeAbrirALoja (DEC-487)", () => {
  it("dia normal: segue sem perguntar", async () => {
    const perguntar = jest.fn();
    expect(await antesDeAbrirALoja("e1", { buscar: async () => dia(false), perguntar })).toBe("seguir");
    expect(perguntar).not.toHaveBeenCalled();
  });

  it.each([
    [true, "definir"],
    [false, "parar"],
  ])("dia fechado, resposta %s: %s", async (resposta, passo) => {
    const buscar = jest.fn(async () => dia(true));
    const perguntar = jest.fn(async () => resposta);
    expect(await antesDeAbrirALoja("e1", { buscar, perguntar })).toBe(passo);
    expect(buscar).toHaveBeenCalledWith("e1");
    expect(perguntar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Hoje é dia fechado" }));
  });

  it("sem resposta do servidor: segue, e ele decide", async () => {
    const buscar = async () => Promise.reject(new Error("rede"));
    expect(await antesDeAbrirALoja("e1", { buscar, perguntar: jest.fn() })).toBe("seguir");
  });
});

describe("os textos não prometem abrir sem ninguém (regra de 26/09)", () => {
  it("ninguém trabalhando: abre quando um profissional começar, em uma linha", () => {
    expect(NINGUEM_TRABALHANDO.mensagem).toBe("A loja abre quando um profissional começar.");
    expect(NINGUEM_TRABALHANDO.mensagem.length).toBeLessThanOrEqual(70);
  });

  it("horário definido: só diz que está aberta quando está", () => {
    expect(avisoDoDiaDefinido(false).mensagem).toBe(NINGUEM_TRABALHANDO.mensagem);
    expect(avisoDoDiaDefinido(true).mensagem).toBe("A loja está aberta.");
  });
});

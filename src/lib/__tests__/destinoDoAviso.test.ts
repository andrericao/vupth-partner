import { irParaODestino, liberarDestino, primeiroToque, _zerarDestino, _zerarToques } from "@lib/destinoDoAviso";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

// aviso-abre-tela-do-profissional (DEC-339): o destino do toque espera a abertura do app.
describe("destinoDoAviso", () => {
  beforeEach(() => {
    _zerarDestino();
    _zerarToques();
  });

  it("antes da abertura guarda o destino e nao navega", () => {
    const navegar = jest.fn();
    irParaODestino("/(professional)/cut-requests", navegar);
    expect(navegar).not.toHaveBeenCalled();
  });

  it("ao liberar com a sessao aberta, vai ao destino guardado uma vez so", () => {
    irParaODestino("/(professional)/cut-requests");
    const navegar = jest.fn();
    liberarDestino(true, navegar);
    expect(navegar).toHaveBeenCalledWith("/(professional)/cut-requests");
    liberarDestino(true, navegar);
    expect(navegar).toHaveBeenCalledTimes(1);
  });

  it("ao liberar sem sessao (tela de login), descarta o destino", () => {
    irParaODestino("/(professional)/cut-requests");
    const navegar = jest.fn();
    liberarDestino(false, navegar);
    expect(navegar).not.toHaveBeenCalled();
  });

  it("depois da abertura, navega na hora (app aberto ou em segundo plano)", () => {
    liberarDestino(true, jest.fn());
    const navegar = jest.fn();
    irParaODestino("/(professional)/queue", navegar);
    expect(navegar).toHaveBeenCalledWith("/(professional)/queue");
  });

  it("sem navegar injetado, usa o router.push", () => {
    const { router } = jest.requireMock("expo-router");
    liberarDestino(true);
    irParaODestino("/(professional)/encaixes");
    expect(router.push).toHaveBeenCalledWith("/(professional)/encaixes");
  });

  it("o mesmo toque (listener e ultima resposta) so e tratado uma vez", () => {
    expect(primeiroToque("n1")).toBe(true);
    expect(primeiroToque("n1")).toBe(false);
    expect(primeiroToque("n2")).toBe(true);
    expect(primeiroToque(undefined)).toBe(true);
  });
});

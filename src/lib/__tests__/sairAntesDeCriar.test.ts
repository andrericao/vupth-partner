import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { useAuthStore } from "@store/auth.store";
import { abrirCadastroDaLoja, avisoDeSairAntes, avisouSairAntes, lojaDeOutraPessoa, podeCriarLoja } from "../sairAntesDeCriar";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() } }));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn() }));
jest.mock("@store/auth.store", () => ({ useAuthStore: { getState: jest.fn() } }));

const get = api.get as jest.Mock;
const perguntar = confirmar as jest.Mock;
const papeis = (...roles: string[]) => (useAuthStore.getState as jest.Mock).mockReturnValue({ user: { roles } });
const servidor = (atual: string | null, minhas: string[] = []) =>
  get.mockImplementation(async (url: string) =>
    url === "/establishment/mine"
      ? { data: minhas.map((id) => ({ id })) }
      : { data: { establishment_id: atual, establishment_name: atual && "Barbearia do Zé" } }
  );

beforeEach(() => jest.resetAllMocks());

// DEC-513 (Andre, 24/12): sair da loja em que atende antes de criar outra; filial propria e excecao.
describe("sair da loja antes de criar outra", () => {
  it("quem não é profissional cria, sem consultar nada", async () => {
    papeis("CLIENT", "OWNER");
    expect(await lojaDeOutraPessoa()).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("profissional sem loja, ou sem perfil ainda, cria", async () => {
    papeis("PROFESSIONAL");
    servidor(null);
    expect(await lojaDeOutraPessoa()).toBeNull();
    get.mockRejectedValue({ response: { status: 404 } });
    expect(await lojaDeOutraPessoa()).toBeNull();
  });

  it("profissional em loja de outra pessoa tem de sair, e a rota do dono nem é chamada", async () => {
    papeis("PROFESSIONAL");
    servidor("zé");
    expect(await lojaDeOutraPessoa()).toEqual({ nome: "Barbearia do Zé" });
    expect(get.mock.calls).toEqual([["/professional/me"]]);
  });

  it("dono que atende na própria loja cria outra unidade; em loja de outra pessoa, tem de sair", async () => {
    papeis("PROFESSIONAL", "OWNER");
    servidor("minha", ["minha", "filial"]);
    expect(await lojaDeOutraPessoa()).toBeNull();
    servidor("zé", ["minha"]);
    expect(await lojaDeOutraPessoa()).toEqual({ nome: "Barbearia do Zé" });
  });

  it("sem rede o erro sobe: sem saber, não cria", async () => {
    papeis("PROFESSIONAL");
    get.mockRejectedValue(new Error("sem rede"));
    await expect(podeCriarLoja(jest.fn())).rejects.toThrow("sem rede");
  });

  it("o aviso leva ao Vínculo só se a pessoa quiser, e nos dois casos não cria", async () => {
    papeis("PROFESSIONAL");
    servidor("zé");
    const ir = jest.fn();
    perguntar.mockResolvedValue(false);
    expect(await podeCriarLoja(ir)).toBe(false);
    expect(ir).not.toHaveBeenCalled();
    perguntar.mockResolvedValue(true);
    expect(await podeCriarLoja(ir)).toBe(false);
    expect(ir).toHaveBeenCalledTimes(1);
    expect(perguntar).toHaveBeenLastCalledWith(avisoDeSairAntes("Barbearia do Zé"));
  });

  it("o texto cabe sem o nome da loja", () => {
    expect(avisoDeSairAntes(null).mensagem).toBe("Para criar uma loja, saia dela primeiro.");
    expect(avisoDeSairAntes("Barbearia do Zé").mensagem).toBe("Para criar uma loja, saia de Barbearia do Zé primeiro.");
  });

  it("o servidor recusou por isso: o mesmo aviso; outro erro segue o caminho de sempre", async () => {
    const ir = jest.fn();
    perguntar.mockResolvedValue(true);
    const recusa = { response: { status: 409, data: { code: "LEAVE_ESTABLISHMENT_FIRST" } } };
    expect(await avisouSairAntes(recusa, ir)).toBe(true);
    expect(ir).toHaveBeenCalledTimes(1);
    expect(await avisouSairAntes({ response: { status: 409, data: { code: "OWNER_STORE_LIMIT" } } }, ir)).toBe(false);
    expect(await avisouSairAntes(new Error("sem rede"), ir)).toBe(false);
    expect(perguntar).toHaveBeenCalledTimes(1);
  });

  it("a porta: presa, não abre; livre ou sem rede, abre", async () => {
    papeis("PROFESSIONAL");
    const abrir = jest.fn();
    servidor("zé");
    perguntar.mockResolvedValue(false);
    await abrirCadastroDaLoja(abrir, jest.fn());
    expect(abrir).not.toHaveBeenCalled();
    servidor(null);
    await abrirCadastroDaLoja(abrir, jest.fn());
    get.mockRejectedValue(new Error("sem rede"));
    await abrirCadastroDaLoja(abrir, jest.fn());
    expect(abrir).toHaveBeenCalledTimes(2);
  });
});

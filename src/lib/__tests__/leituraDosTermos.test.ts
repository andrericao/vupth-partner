import { api } from "@lib/api";
import {
  buscarLeitura,
  registrarLeitura,
  precisaLer,
  ehVersaoVelha,
  VERSAO_DOS_TERMOS,
} from "../leituraDosTermos";
import { VERSAO_DO_TEXTO } from "@components/TermosEPrivacidade";

jest.mock("@lib/api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));

const get = api.get as jest.Mock;
const post = api.post as jest.Mock;

// leitura-obrigatoria-na-virada (PAR-19, DEC-323): contrato /profile/me/terms-reading.
describe("leituraDosTermos", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it("le o estado da leitura do servidor", async () => {
    get.mockResolvedValue({ data: { version: "2026-11-15", required: true, read_at: null } });
    await expect(buscarLeitura()).resolves.toEqual({ version: "2026-11-15", required: true, read_at: null });
    expect(get).toHaveBeenCalledWith("/profile/me/terms-reading");
  });

  it("sem a rota (404) ou sem corpo: nada a ler", async () => {
    get.mockRejectedValueOnce({ response: { status: 404 } });
    await expect(buscarLeitura()).resolves.toBeNull();
    get.mockResolvedValueOnce({ data: undefined });
    await expect(buscarLeitura()).resolves.toBeNull();
  });

  it("outro erro sobe (a query tenta de novo)", async () => {
    get.mockRejectedValue({ response: { status: 500 } });
    await expect(buscarLeitura()).rejects.toEqual({ response: { status: 500 } });
  });

  it("o Li manda a versao do texto que o app mostra", async () => {
    post.mockResolvedValue({});
    await registrarLeitura();
    expect(post).toHaveBeenCalledWith("/profile/me/terms-reading", { version: VERSAO_DOS_TERMOS });
    await registrarLeitura("2027-01-01");
    expect(post).toHaveBeenLastCalledWith("/profile/me/terms-reading", { version: "2027-01-01" });
  });

  it("so exige com required true", () => {
    expect(precisaLer(null)).toBe(false);
    expect(precisaLer(undefined)).toBe(false);
    expect(precisaLer({ version: "x", required: false })).toBe(false);
    expect(precisaLer({ version: "x", required: true })).toBe(true);
  });

  it("reconhece o 409 de versao velha", () => {
    expect(ehVersaoVelha({ response: { status: 409, data: { code: "TERMS_VERSION_OUTDATED" } } })).toBe(true);
    expect(ehVersaoVelha({ response: { status: 409, data: { code: "OUTRO" } } })).toBe(false);
    expect(ehVersaoVelha({ response: { status: 500 } })).toBe(false);
    expect(ehVersaoVelha(undefined)).toBe(false);
  });

  it("a versao mandada e a do texto mostrado (15/11/2026)", () => {
    expect(VERSAO_DOS_TERMOS).toBe("2026-11-15");
    expect(VERSAO_DO_TEXTO).toMatch(/15 de novembro de 2026/);
  });
});

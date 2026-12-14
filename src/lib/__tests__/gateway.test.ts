import { api } from "@lib/api";
import { buscarGateway, pagaPeloApp, avisoDeTeste, cpfPendente } from "@lib/gateway";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() } }));

// pagamento-pelo-asaas-no-partner (DEC-119; Backend dea2d00).
describe("gateway", () => {
  afterEach(() => jest.clearAllMocks());

  it("le a conexao em GET /payment-gateway", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { connected: true, mode: "SANDBOX" } });
    await expect(buscarGateway()).resolves.toEqual({ connected: true, mode: "SANDBOX", notice: null , cpf_required: false, cpf_pending: false, cpf_deadline: null });
    expect(api.get).toHaveBeenCalledWith("/payment-gateway");
    (api.get as jest.Mock).mockResolvedValue({ data: { connected: false } });
    await expect(buscarGateway()).resolves.toEqual({ connected: false, mode: null, notice: null , cpf_required: false, cpf_pending: false, cpf_deadline: null });
  });

  it("traz o aviso de 7 dias enquanto o Backend o manda (DEC-163)", async () => {
    const notice = { opened_at: "2026-11-10T10:00:00", changes_at: "2026-11-17T10:00:00" };
    (api.get as jest.Mock).mockResolvedValue({ data: { connected: false, notice } });
    await expect(buscarGateway()).resolves.toEqual({ connected: false, mode: null, notice , cpf_required: false, cpf_pending: false, cpf_deadline: null });
  });

  it("sem resposta util, desconectado: o fluxo de sempre", async () => {
    (api.get as jest.Mock).mockRejectedValue(new Error("404"));
    await expect(buscarGateway()).resolves.toEqual({ connected: false, mode: null, notice: null , cpf_required: false, cpf_pending: false, cpf_deadline: null });
    (api.get as jest.Mock).mockResolvedValue(undefined);
    await expect(buscarGateway()).resolves.toEqual({ connected: false, mode: null, notice: null , cpf_required: false, cpf_pending: false, cpf_deadline: null });
  });

  it("so sai pelo app quando conectado e a partir de R$ 5,00", () => {
    expect(pagaPeloApp({ connected: true, mode: "REAL" }, 30)).toBe(true);
    expect(pagaPeloApp({ connected: true, mode: "REAL" }, 5)).toBe(true);
    expect(pagaPeloApp({ connected: true, mode: "REAL" }, 4.9)).toBe(false);
    expect(pagaPeloApp({ connected: false }, 30)).toBe(false);
    expect(pagaPeloApp(null, 30)).toBe(false);
  });

  it("a faixa de teste so no sandbox conectado", () => {
    expect(avisoDeTeste({ connected: true, mode: "SANDBOX" })).toBe("Pagamento de teste, sem dinheiro de verdade.");
    expect(avisoDeTeste({ connected: true, mode: "REAL" })).toBeNull();
    expect(avisoDeTeste({ connected: false, mode: "SANDBOX" })).toBeNull();
    expect(avisoDeTeste(undefined)).toBeNull();
  });

  it("faixa-cpf-pendente (DEC-273): le cpf_required e cpf_pending; so booleano verdadeiro conta", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { connected: true, mode: "REAL", cpf_required: true, cpf_pending: true } });
    await expect(buscarGateway()).resolves.toEqual({ connected: true, mode: "REAL", notice: null, cpf_required: true, cpf_pending: true, cpf_deadline: null });
    (api.get as jest.Mock).mockResolvedValue({ data: { connected: true, cpf_required: "sim", cpf_pending: 1 } });
    await expect(buscarGateway()).resolves.toMatchObject({ cpf_required: false, cpf_pending: false, cpf_deadline: null });
  });

  it("cpf-prazo-e-trava (BAK 825f7af5): le o cpf_deadline como veio", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { connected: true, cpf_pending: true, cpf_deadline: "2026-12-07T03:00:00Z" } });
    await expect(buscarGateway()).resolves.toMatchObject({ cpf_pending: true, cpf_deadline: "2026-12-07T03:00:00Z" });
  });

  it("cpfPendente: loja CPF_PENDING ou trava valendo para quem esta logado", () => {
    expect(cpfPendente(null, "CPF_PENDING")).toBe(true);
    expect(cpfPendente({ connected: true, cpf_required: true, cpf_pending: true })).toBe(true);
    expect(cpfPendente({ connected: true, cpf_required: false, cpf_pending: true })).toBe(false);
    expect(cpfPendente({ connected: true, cpf_required: true, cpf_pending: false }, null)).toBe(false);
    expect(cpfPendente(undefined, "OUTRO")).toBe(false);
  });
});

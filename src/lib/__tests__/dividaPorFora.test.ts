import { api } from "@lib/api";
import {
  buscarDivida,
  buscarHistoricoDaDivida,
  textoDaDivida,
  ehAbatimento,
  abatimentoAAbater,
  itensDaDivida,
  type DividaPorFora,
} from "@lib/dividaPorFora";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() }, getApiErrorMessage: (_e: any, f: string) => f }));

const BASE: DividaPorFora = {
  real: true, open_amount: 0, simulated_amount: 0, limit: 25, over_limit: false, items: [],
};

describe("dividaPorFora", () => {
  it("le GET /professional/me/debt e normaliza", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { ...BASE, open_amount: "5.8", items: null } });
    const d = await buscarDivida();
    expect(api.get).toHaveBeenCalledWith("/professional/me/debt");
    expect(d?.open_amount).toBe(5.8);
    expect(d?.items).toEqual([]);
  });

  it("falha ou resposta vazia: null (a faixa some)", async () => {
    (api.get as jest.Mock).mockRejectedValueOnce(new Error("x"));
    expect(await buscarDivida()).toBeNull();
    (api.get as jest.Mock).mockResolvedValueOnce({ data: null });
    expect(await buscarDivida()).toBeNull();
  });

  it("sem divida nenhuma, nada a mostrar", () => {
    expect(textoDaDivida(null)).toBeNull();
    expect(textoDaDivida(BASE)).toBeNull();
  });

  it("flag desligada: mostra o simulado como teste", () => {
    const t = textoDaDivida({ ...BASE, real: false, simulated_amount: 2.9 });
    expect(t?.titulo).toBe("R$ 2,90 de dívida (teste)");
    expect(t?.teste).toBe(true);
    expect(t?.pix).toBeNull();
  });

  it("divida real abaixo do limite: so avisa, sem Pix", () => {
    const t = textoDaDivida({ ...BASE, open_amount: 5.8, pix_copy_paste: "000201" });
    expect(t?.titulo).toBe("Você deve R$ 5,80 ao app");
    expect(t?.pix).toBeNull();
  });

  it("passou do limite: leva o Pix de cobranca", () => {
    const t = textoDaDivida({ ...BASE, open_amount: 26.1, over_limit: true, pix_copy_paste: "000201" });
    expect(t?.detalhe).toMatch(/Passou de R\$ 25,00/);
    expect(t?.pix).toBe("000201");
  });
});

describe("abatimento-na-divida (DEC-343)", () => {
  const abat = (status: string) => ({ attendance_id: status, amount: -5, origin: "ABATEMENT", status });
  it("reconhece o abatimento e o que ainda esta a abater", () => {
    expect(ehAbatimento({ origin: "abatement" })).toBe(true);
    expect(ehAbatimento({ origin: "CASH" })).toBe(false);
    expect(ehAbatimento({ origin: null })).toBe(false);
    expect(abatimentoAAbater(abat("PENDING"))).toBe(true);
    expect(abatimentoAAbater(abat("OPEN"))).toBe(false);
    expect(abatimentoAAbater({ origin: "CASH", status: "PENDING" })).toBe(false);
  });
  it("o abatimento cancelado some da lista; o resto fica", () => {
    const itens = [
      { attendance_id: "d", amount: 2.9, origin: "CASH", status: "OPEN" },
      abat("PENDING"),
      abat("OPEN"),
      abat("CANCELED"),
    ];
    expect(itensDaDivida(itens).map((i) => i.attendance_id)).toEqual(["d", "PENDING", "OPEN"]);
    expect(itensDaDivida(null)).toEqual([]);
  });
});

describe("historico-de-dividas (DEC-348)", () => {
  it("le GET /professional/me/debt/history com as datas do periodo e normaliza", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({
      data: { date_from: "2026-12-06", date_to: "2026-12-12", debt_amount: "7.9", abated_amount: "5", settled_amount: null, items: null },
    });
    const h = await buscarHistoricoDaDivida("2026-12-06", "2026-12-12");
    expect(api.get).toHaveBeenCalledWith("/professional/me/debt/history", {
      params: { dateFrom: "2026-12-06", dateTo: "2026-12-12" },
    });
    expect(h).toMatchObject({ debt_amount: 7.9, abated_amount: 5, settled_amount: 0, items: [] });
  });

  it("falha ou resposta vazia: null (a secao some)", async () => {
    (api.get as jest.Mock).mockRejectedValueOnce(new Error("x"));
    expect(await buscarHistoricoDaDivida("a", "b")).toBeNull();
    (api.get as jest.Mock).mockResolvedValueOnce({ data: null });
    expect(await buscarHistoricoDaDivida("a", "b")).toBeNull();
  });
});

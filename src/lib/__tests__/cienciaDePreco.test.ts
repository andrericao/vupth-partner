import { api } from "@lib/api";
import {
  buscarPolitica,
  darCiencia,
  diaDaMudanca,
  temAvisoDePreco,
  tituloDoAviso,
  type PoliticaDePreco,
} from "../cienciaDePreco";

jest.mock("@lib/api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));

const MUDANCA = { service_id: "s1", name: "Corte", old_price: 30, new_price: 32.9, pro_receives: 30 };
const p = (o: Partial<PoliticaDePreco>): PoliticaDePreco => ({ version: 3, acknowledged: false, changes: [MUDANCA], ...o });

describe("aviso-de-preco-7-dias (DEC-414)", () => {
  beforeEach(() => {
    (api.get as jest.Mock).mockReset();
    (api.post as jest.Mock).mockReset().mockResolvedValue({});
  });

  it("so avisa quem tem preco que muda e ainda nao leu", () => {
    expect(temAvisoDePreco(null)).toBe(false);
    expect(temAvisoDePreco(p({ changes: [] }))).toBe(false);
    expect(temAvisoDePreco(p({ acknowledged: true }))).toBe(false);
    expect(temAvisoDePreco(p({}))).toBe(true);
  });

  it("a data X no titulo", () => {
    expect(diaDaMudanca("2026-12-25T15:00:00Z")).toBe("25/12");
    expect(diaDaMudanca("x")).toBe("");
    expect(tituloDoAviso({ deadline_at: "2026-12-25T15:00:00Z" })).toBe("Seus preços mudam em 25/12");
    expect(tituloDoAviso({ deadline_at: null })).toBe("Seus preços vão mudar");
  });

  it("le os precos como numero; Backend antigo, sem changes, nao avisa", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { version: 0, acknowledged: false, changes: [{ ...MUDANCA, old_price: "30.00", new_price: "x" }] } });
    const lida = await buscarPolitica();
    expect(lida?.changes[0]).toMatchObject({ old_price: 30, new_price: 0, pro_receives: 30 });
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { version: 2, acknowledged: false, noticed_at: "x", blocked: true } });
    expect(temAvisoDePreco(await buscarPolitica())).toBe(false);
    (api.get as jest.Mock).mockResolvedValueOnce({ data: null });
    expect(await buscarPolitica()).toBeNull();
  });

  it("404 nao e erro; outro erro sobe", async () => {
    (api.get as jest.Mock).mockRejectedValueOnce({ response: { status: 404 } });
    expect(await buscarPolitica()).toBeNull();
    (api.get as jest.Mock).mockRejectedValueOnce({ response: { status: 500 } });
    await expect(buscarPolitica()).rejects.toEqual({ response: { status: 500 } });
  });

  it("o ack devolve a mesma versao, inclusive 0", async () => {
    await darCiencia(0);
    expect(api.post).toHaveBeenCalledWith("/professional/me/price-policy/ack", { version: 0 });
  });
});

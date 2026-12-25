import { api } from "@lib/api";
import { perguntarPagamento } from "@lib/pagamento";
import { chaveDoCodigo, pixDoAtendimento } from "@lib/qrDoPix";

jest.mock("@lib/api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));

const campo = (id: string, valor: string) => id + String(valor.length).padStart(2, "0") + valor;
const codigoCom = (chave: string) =>
  campo("00", "01") + campo("26", campo("00", "br.gov.bcb.pix") + campo("01", chave)) + campo("53", "986") + campo("54", "32.90");
const EMAIL = "joao@example.com";
const pagamento = (extra = {}) => ({
  status: "PENDING", amount: 32.9, pix_copy_paste: codigoCom(EMAIL), key_type: "EMAIL", holder_name: "João", ...extra,
});

describe("chaveDoCodigo", () => {
  it("le a chave de dentro do copia-e-cola", () => {
    expect(chaveDoCodigo(codigoCom(EMAIL))).toBe(EMAIL);
    expect(chaveDoCodigo(codigoCom("+5511988887777"))).toBe("+5511988887777");
  });

  it("codigo cortado, sem conta ou sem chave: null", () => {
    expect(chaveDoCodigo(codigoCom(EMAIL).slice(0, 30))).toBeNull();
    expect(chaveDoCodigo("lixo")).toBeNull();
    expect(chaveDoCodigo("")).toBeNull();
    expect(chaveDoCodigo(campo("00", "01"))).toBeNull();
    expect(chaveDoCodigo(campo("26", campo("00", "br.gov.bcb.pix")))).toBeNull();
  });
});

describe("pixDoAtendimento", () => {
  it("sem chave cadastrada: null", () => {
    expect(pixDoAtendimento(pagamento({ pix_copy_paste: null }), "Ana")).toBeNull();
    expect(pixDoAtendimento(pagamento({ pix_copy_paste: "" }), "Ana")).toBeNull();
    expect(pixDoAtendimento(null, "Ana")).toBeNull();
  });

  it("pix_key do servidor vale antes da chave do codigo", () => {
    expect(pixDoAtendimento(pagamento(), "Ana")?.chave).toBe(EMAIL);
    expect(pixDoAtendimento(pagamento({ pix_key: "loja@example.com" }), "Ana")?.chave).toBe("loja@example.com");
  });

  it("telefone sai com DDD, sem o +55", () => {
    const pix = pixDoAtendimento(pagamento({ pix_copy_paste: codigoCom("+5511988887777"), key_type: "PHONE" }), null);
    expect(pix).toMatchObject({ chave: "(11) 98888-7777", tipoDaChave: "Telefone", cliente: null });
  });

  it("codigo que nao se le: mostra so o QR", () => {
    const pix = pixDoAtendimento({ pix_copy_paste: "lixo" }, null);
    expect(pix).toEqual({ codigo: "lixo", valor: 0, cliente: null, chave: null, tipoDaChave: null, titular: null });
  });
});

describe("perguntarPagamento com o QR (DEC-525)", () => {
  const rodar = async (data: unknown, resposta: boolean, comQr = true) => {
    jest.resetAllMocks();
    (api.get as jest.Mock).mockResolvedValueOnce({ data });
    const perguntar = jest.fn().mockResolvedValue(true);
    const mostrarQr = jest.fn().mockResolvedValue(resposta);
    const r = await perguntarPagamento("a1", { perguntar, cliente: "Ana", ...(comQr ? { mostrarQr } : {}) });
    return { r, perguntar, mostrarQr };
  };

  it("sem app e com chave: o QR no lugar da pergunta; fechar nao e Não recebi, e nada vai ao servidor (DEC-531)", async () => {
    for (const resposta of [true, false]) {
      const { r, perguntar, mostrarQr } = await rodar(pagamento(), resposta);
      expect(r).toBe(resposta || undefined);
      expect(mostrarQr).toHaveBeenCalledWith(expect.objectContaining({ chave: EMAIL, valor: 32.9, cliente: "Ana" }));
      expect(perguntar).not.toHaveBeenCalled();
      expect(api.post).not.toHaveBeenCalled();
    }
  });

  it("com app, sem chave ou ja avisado pelo cliente: a pergunta de sempre", async () => {
    const casos: [unknown, boolean][] = [
      [pagamento(), false],
      [pagamento({ pix_copy_paste: null }), true],
      [pagamento({ status: "AWAITING_CONFIRMATION" }), true],
    ];
    for (const [data, comQr] of casos) {
      const { perguntar, mostrarQr } = await rodar(data, true, comQr);
      expect(perguntar).toHaveBeenCalledTimes(1);
      expect(mostrarQr).not.toHaveBeenCalled();
    }
  });

  it("ja pago: nem QR nem pergunta", async () => {
    const { r, perguntar, mostrarQr } = await rodar(pagamento({ status: "PAID" }), true);
    expect(r).toBeUndefined();
    expect(perguntar).not.toHaveBeenCalled();
    expect(mostrarQr).not.toHaveBeenCalled();
  });
});

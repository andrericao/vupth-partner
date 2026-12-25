import { api } from "@lib/api";
import {
  perguntarPagamento,
  obterPagamentosPendentes,
  confirmarRecebimento,
  isPaymentEvent,
  buscarTaxas,
  linhasDasTaxas,
  observacaoDoPagamento,
  rotuloDoPagamento,
} from "@lib/pagamento";

jest.mock("@lib/api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));
const mockConfirmar = jest.fn();
jest.mock("@lib/confirmar", () => ({ confirmarOuSair: (...a: unknown[]) => mockConfirmar(...a) }));

// pagamento-pix (adendos 1a0616c e 62295f1): antes do Finalizar ou do Iniciar
// proximo, o app le o pagamento. PAID -> sem pergunta; PENDING ou
// AWAITING_CONFIRMATION -> "Recebeu o pagamento?".
describe("taxas do Recebi (PAR-6, BAK 4b1fb2c)", () => {
  beforeEach(() => jest.resetAllMocks());
  const TAXAS = { app_percent_fee: 1.08, rounding_fee: 0.74, gateway_fee_simulated: 2.08 };

  it("servico legado, sem fees_active: nenhuma linha", () => {
    expect(linhasDasTaxas({ app_percent_fee: 1 })).toEqual([]);
    expect(linhasDasTaxas(null)).toEqual([]);
  });

  it("fees_active falso risca; verdadeiro nao", () => {
    const riscadas = linhasDasTaxas({ ...TAXAS, fees_active: false });
    expect(riscadas.map((l) => l.rotulo)).toEqual(["Taxa do app (2%)", "Arredondamento", "Taxa da empresa de pagamento"]);
    expect(riscadas.every((l) => l.riscada)).toBe(true);
    expect(linhasDasTaxas({ ...TAXAS, fees_active: true }).some((l) => l.riscada)).toBe(false);
  });

  it("DEC-186: com desconto, o Você recebe fica so no calculo", () => {
    const l = linhasDasTaxas({ ...TAXAS, fees_active: false, amount: 22.9, breakdown: { discounted: true } });
    expect(l.map((x) => x.rotulo)).not.toContain("Você recebe");
  });

  it("Você recebe: so com a chave desligada, com taxas e com o valor", () => {
    expect(linhasDasTaxas({ ...TAXAS, fees_active: true, amount: 53.9 }).map((l) => l.rotulo)).not.toContain("Você recebe");
    expect(linhasDasTaxas({ fees_active: false, amount: 53.9 })).toEqual([]);
    expect(linhasDasTaxas({ ...TAXAS, fees_active: false, amount: null }).map((l) => l.rotulo)).not.toContain("Você recebe");
  });

  it("a pergunta do Recebi leva as linhas", async () => {
    const pergunta = jest.fn().mockResolvedValue(true);
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { status: "PENDING", amount: 53.9, ...TAXAS, fees_active: false } });
    await perguntarPagamento("a1", { perguntar: pergunta });
    const linhas = pergunta.mock.calls[0][0].linhas;
    expect(linhas).toHaveLength(4);
    expect(linhas[3]).toEqual({ rotulo: "Você recebe", valor: "R$ 53,90" });
  });

  it("buscarTaxas: falha ou demora abre sem as linhas", async () => {
    (api.get as jest.Mock).mockRejectedValueOnce(new Error("rede"));
    await expect(buscarTaxas("a1")).resolves.toEqual([]);
    (api.get as jest.Mock).mockReturnValueOnce(new Promise(() => {}));
    await expect(buscarTaxas("a1", 1)).resolves.toEqual([]);
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { ...TAXAS, fees_active: true } });
    await expect(buscarTaxas("a1")).resolves.toHaveLength(3);
  });
});

describe("perguntarPagamento", () => {
  beforeEach(() => jest.resetAllMocks());
  const pergunta = jest.fn();

  it("ja pago: nao pergunta e nao manda resposta", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { status: "PAID", amount: 31.9 } });
    await expect(perguntarPagamento("a1", { perguntar: pergunta })).resolves.toBeUndefined();
    expect(api.get).toHaveBeenCalledWith("/attendances/a1/payment");
    expect(pergunta).not.toHaveBeenCalled();
  });

  it("pendente: pergunta com o valor; Sim = true, Nao = false", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { status: "PENDING", amount: 31.9 } });
    pergunta.mockResolvedValueOnce(true);
    await expect(perguntarPagamento("a1", { perguntar: pergunta })).resolves.toBe(true);
    expect(pergunta).toHaveBeenCalledWith(expect.objectContaining({ mensagem: expect.stringContaining("R$ 31,90") }));
    pergunta.mockResolvedValueOnce(false);
    await expect(perguntarPagamento("a1", { perguntar: pergunta })).resolves.toBe(false);
  });

  it("o cliente disse que pagou: a pergunta pede para conferir", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { status: "AWAITING_CONFIRMATION", amount: 45 } });
    pergunta.mockResolvedValueOnce(true);
    await perguntarPagamento("a1", { perguntar: pergunta });
    expect(pergunta).toHaveBeenCalledWith(expect.objectContaining({ mensagem: expect.stringMatching(/diz que pagou/) }));
  });

  // recebi-ao-finalizar-corte (Andre, 25/10): a pergunta aparece sempre que o pagamento segue
  // pendente, com ou sem Asaas; com o nome do cliente quando se sabe.
  it("mostra o nome do cliente e o valor; Confirmar = true, Nao recebi = false", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { status: "PENDING", amount: 31.9 } });
    pergunta.mockResolvedValueOnce(true);
    await expect(perguntarPagamento("a1", { perguntar: pergunta, cliente: "Ana" })).resolves.toBe(true);
    expect(pergunta).toHaveBeenCalledWith(
      expect.objectContaining({ mensagem: "Ana · R$ 31,90. Se ainda não, fica pendente.", confirmar: "Recebi", cancelar: "Não recebi" })
    );
    pergunta.mockResolvedValueOnce(false);
    await expect(perguntarPagamento("a1", { perguntar: pergunta, cliente: "Ana" })).resolves.toBe(false);
    // DEC-531: a resposta vai ao servidor mesmo sem o "ja paguei"; so o "Recebi" acima nao recusa.
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith("/attendances/a1/payment/refuse");
  });

  it("'Nao recebi' diante do 'ja paguei' do cliente recusa o pagamento (volta a pendente)", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { status: "AWAITING_CONFIRMATION", amount: 45 } });
    (api.post as jest.Mock).mockResolvedValue({});
    pergunta.mockResolvedValueOnce(false);
    await expect(perguntarPagamento("a1", { perguntar: pergunta, cliente: "Bia" })).resolves.toBe(false);
    expect(api.post).toHaveBeenCalledWith("/attendances/a1/payment/refuse");
    expect(pergunta).toHaveBeenCalledWith(expect.objectContaining({ mensagem: "Bia diz que pagou R$ 45,00. Confira no seu banco." }));
  });

  it("sem deps, usa a caixa de confirmacao do app; sem valor, mostra R$ 0,00", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { status: "PENDING" } });
    mockConfirmar.mockResolvedValueOnce(false);
    await expect(perguntarPagamento("a1")).resolves.toBe(false);
    expect(mockConfirmar).toHaveBeenCalledWith(expect.objectContaining({ mensagem: expect.stringContaining("R$ 0,00") }));
  });

  it("resposta vazia: nao pergunta", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: null });
    await expect(perguntarPagamento("a1", { perguntar: pergunta })).resolves.toBeUndefined();
  });

  it("sem pagamento (atendimento antigo, 409) ou falha de rede: finaliza como antes, sem perguntar", async () => {
    (api.get as jest.Mock).mockRejectedValueOnce({ response: { status: 409 } });
    await expect(perguntarPagamento("a1", { perguntar: pergunta })).resolves.toBeUndefined();
    (api.get as jest.Mock).mockRejectedValueOnce(new Error("rede"));
    await expect(perguntarPagamento("a1", { perguntar: pergunta })).resolves.toBeUndefined();
    expect(pergunta).not.toHaveBeenCalled();
  });
});

// GUIA_DE_TEXTO.md §4.8 e §1 ("Como se verifica"): botão de uma palavra, título
// que diz o fato, corpo de uma linha (até 70 caracteres), nunca "Sim, ...".
describe("a pergunta do pagamento segue o guia de texto", () => {
  beforeEach(() => jest.resetAllMocks());
  const pergunta = jest.fn();
  const palavras = (texto: string) => texto.trim().split(/\s+/).length;

  it("pendente: Recebeu o pagamento? / R$ X. Se ainda não, fica pendente. / Recebi · Não recebi", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { status: "PENDING", amount: 31.9 } });
    pergunta.mockResolvedValue(true);
    await perguntarPagamento("a1", { perguntar: pergunta });
    const texto = pergunta.mock.calls[0][0];
    expect(texto).toEqual({
      titulo: "Recebeu o pagamento?",
      mensagem: "R$ 31,90. Se ainda não, fica pendente.",
      confirmar: "Recebi",
      cancelar: "Não recebi",
    });
    expect(texto.mensagem.length).toBeLessThanOrEqual(70);
    expect(palavras(texto.confirmar)).toBe(1);
    expect(palavras(texto.cancelar)).toBeLessThanOrEqual(2);
    expect(texto.confirmar).not.toMatch(/^Sim/);
  });
});

describe("recebido-salvo-nao-recebi (DEC-531)", () => {
  beforeEach(() => jest.resetAllMocks());
  const responder = async (status: string, resposta: boolean | null) => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { status, amount: 32.9 } });
    return perguntarPagamento("a1", { perguntar: jest.fn().mockResolvedValue(resposta) });
  };

  it.each(["PENDING", "AWAITING_CONFIRMATION"])("%s: Não recebi sempre vai ao servidor", async (status) => {
    (api.post as jest.Mock).mockResolvedValueOnce({});
    await expect(responder(status, false)).resolves.toBe(false);
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith("/attendances/a1/payment/refuse");
  });

  it("servidor antigo recusa (409): o app segue", async () => {
    (api.post as jest.Mock).mockRejectedValueOnce(new Error("409"));
    await expect(responder("PENDING", false)).resolves.toBe(false);
  });

  it.each(["PENDING", "AWAITING_CONFIRMATION"])("%s: sair sem responder nao e dizer que nao recebeu", async (status) => {
    await expect(responder(status, null)).resolves.toBeUndefined();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("Recebi: nao recusa", async () => {
    await expect(responder("PENDING", true)).resolves.toBe(true);
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe("pagamentos pendentes do profissional (adendo 1a0616c)", () => {
  beforeEach(() => jest.resetAllMocks());

  it("le GET /professional/me/pending-payments", async () => {
    const dados = { awaiting_count: 1, items: [{ attendance_id: "a1", status: "AWAITING_CONFIRMATION" }] };
    (api.get as jest.Mock).mockResolvedValueOnce({ data: dados });
    await expect(obterPagamentosPendentes()).resolves.toEqual(dados);
    expect(api.get).toHaveBeenCalledWith("/professional/me/pending-payments");
  });

  it("resposta vazia vira zero e lista vazia", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: null });
    await expect(obterPagamentosPendentes()).resolves.toEqual({ awaiting_count: 0, items: [] });
  });

  it("Recebi: POST /attendances/{id}/payment/confirm", async () => {
    (api.post as jest.Mock).mockResolvedValueOnce({});
    await confirmarRecebimento("a1");
    // tirar-forma-de-pagamento (Andre, 06/11): sem method, sem corpo.
    expect(api.post).toHaveBeenCalledWith("/attendances/a1/payment/confirm", undefined);
  });

  it("com o valor recebido, manda so o received_amount", async () => {
    (api.post as jest.Mock).mockResolvedValueOnce({});
    await confirmarRecebimento("a1", 25);
    expect(api.post).toHaveBeenCalledWith("/attendances/a1/payment/confirm", { received_amount: 25 });
  });

  it("os eventos do WS de pagamento (PAYMENT_CLAIMED, PAYMENT_CONFIRMED)", () => {
    expect(isPaymentEvent("PAYMENT_CLAIMED")).toBe(true);
    expect(isPaymentEvent("PAYMENT_CONFIRMED")).toBe(true);
    expect(isPaymentEvent("CUT_REQUESTED")).toBe(false);
    expect(isPaymentEvent(undefined)).toBe(false);
  });

  it("a observacao embaixo do card (Andre, 10/10)", () => {
    expect(observacaoDoPagamento("AWAITING_CONFIRMATION")).toBe("Confirme se o pagamento foi efetuado");
    expect(observacaoDoPagamento("PENDING")).toBe("Aguardando o cliente efetuar o pagamento");
  });
});

describe("rotuloDoPagamento (adendo 62295f1: ao lado de qualquer status)", () => {
  it("pago, aguardando ou a confirmar", () => {
    expect(rotuloDoPagamento("PAID")).toBe("pago");
    expect(rotuloDoPagamento("PENDING")).toBe("aguardando pagamento");
    expect(rotuloDoPagamento("AWAITING_CONFIRMATION")).toBe("pagamento a confirmar");
  });
  it("sem pagamento (antigos, cancelados, retirados): nada", () => {
    expect(rotuloDoPagamento(null)).toBeNull();
    expect(rotuloDoPagamento(undefined)).toBeNull();
    expect(rotuloDoPagamento("OUTRO")).toBeNull();
  });
});

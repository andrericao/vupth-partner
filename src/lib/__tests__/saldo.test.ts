import { api } from "@lib/api";
import {
  buscarExtrato,
  buscarSaldo,
  datasDoPeriodo,
  diaDaSemanaEMes,
  servicosAReceber,
  detalheDaLinha,
  textoDaLinha,
  textoDoPendente,
  valorComSinal,
  type LinhaDoExtrato,
  type Pendente,
} from "@lib/saldo";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() } }));

const linha = (l: Partial<LinhaDoExtrato>): LinhaDoExtrato => ({
  date: "2026-12-17", origin: "SERVICE", type: "CUT", direction: "IN", amount: 42.9, ...l,
});

describe("saldo (saldo-em-duas-abas, DEC-399)", () => {
  beforeEach(() => (api.get as jest.Mock).mockReset());

  it("datas do periodo: dias corridos, com o de hoje dentro (DEC-478)", () => {
    const quinta = new Date(2026, 11, 17);
    expect(datasDoPeriodo("hoje", quinta)).toEqual({ dateFrom: "2026-12-17", dateTo: "2026-12-17" });
    expect(datasDoPeriodo("7dias", quinta)).toEqual({ dateFrom: "2026-12-11", dateTo: "2026-12-17" });
    expect(datasDoPeriodo("30dias", quinta)).toEqual({ dateFrom: "2026-11-18", dateTo: "2026-12-17" });
    expect(datasDoPeriodo("60dias", quinta)).toEqual({ dateFrom: "2026-10-19", dateTo: "2026-12-17" });
    // virada do ano
    expect(datasDoPeriodo("7dias", new Date(2027, 0, 3))).toEqual({ dateFrom: "2026-12-28", dateTo: "2027-01-03" });
  });

  it("GET /professional/me/balance com o periodo e a origem; numeros normalizados", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({
      data: { balance: "1280", services: 1240, bonus: 40, to_receive: 40, to_pay: 5, pending_count: 2, pending: [{ type: "DEBT", direction: "OUT", amount: "5" }] },
    });
    const s = await buscarSaldo("30dias", "SERVICE");
    expect(api.get).toHaveBeenCalledWith("/professional/me/balance", { params: { ...datasDoPeriodo("30dias"), origin: "SERVICE" } });
    expect(s.balance).toBe(1280);
    expect(s.pending[0].amount).toBe(5);
  });

  it("sem pendentes na resposta: lista vazia", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { balance: 0 } });
    const s = await buscarSaldo("30dias", null);
    expect(api.get).toHaveBeenCalledWith("/professional/me/balance", { params: datasDoPeriodo("30dias") });
    expect(s.pending).toEqual([]);
    expect(s.to_pay).toBe(0);
  });

  it("GET /professional/me/statement com a pagina e o tamanho", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { page: 1, size: 20, total: 25, items: [linha({ amount: "28.9" as any })] } });
    const e = await buscarExtrato("60dias", "BONUS", 1);
    const [, opcoes] = (api.get as jest.Mock).mock.calls[0];
    expect(opcoes.params).toMatchObject({ origin: "BONUS", page: 1, size: 20 });
    expect(opcoes.params.dateFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(e.items[0].amount).toBe(28.9);
    expect(e.total).toBe(25);
  });

  it("extrato sem itens: lista vazia", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: null });
    const e = await buscarExtrato("30dias", null);
    expect(e.items).toEqual([]);
    expect(e.size).toBe(20);
  });

  it("valor com sinal: entrada +, saida −", () => {
    expect(valorComSinal("IN", 42.9)).toBe("+ R$ 42,90");
    expect(valorComSinal("OUT", 5)).toBe("− R$ 5,00");
  });

  it("texto de cada tipo de linha, como no mockup", () => {
    expect(textoDaLinha(linha({ title: "Corte", client_first_name: "João" }))).toEqual({ titulo: "Corte · João", detalhe: "17/12 · serviço" });
    expect(textoDaLinha(linha({ type: "BONUS", origin: "BONUS", campaign_name: "Verão 2026", date: "2026-12-15" }))).toEqual({
      titulo: "Verão 2026",
      detalhe: "15/12 · bonificação paga",
    });
    expect(textoDaLinha(linha({ type: "DEBT_ABATEMENT", direction: "OUT", date: "2026-12-15" }))).toEqual({ titulo: "Abatimento de dívida", detalhe: "15/12" });
    expect(textoDaLinha(linha({ type: "DEBT_SETTLED", direction: "OUT" })).titulo).toBe("Acerto da dívida");
    expect(textoDaLinha(linha({ type: "COUPON_REFUND" })).titulo).toBe("Reembolso do cupom");
    expect(textoDaLinha(linha({ type: "COUPON_REFUND_REVERSAL", direction: "OUT" })).titulo).toBe("Estorno do reembolso do cupom");
    expect(textoDaLinha(linha({ type: "BONUS_REVERSAL", origin: "BONUS", direction: "OUT" }))).toEqual({
      titulo: "Bonificação",
      detalhe: "17/12 · estorno da bonificação",
    });
    expect(textoDaLinha(linha({ type: "CUT" })).titulo).toBe("Serviço");
    expect(textoDaLinha(linha({ type: "NOVO", origin: "BONUS", campaign_name: "X" })).titulo).toBe("X");
    expect(textoDaLinha(linha({ type: "NOVO", date: "" })).detalhe).toBe("");
  });

  it("pendentes: bonificacao com a quarta do pagamento, divida e reembolso", () => {
    expect(diaDaSemanaEMes("2026-12-23")).toBe("quarta, 23/12");
    expect(diaDaSemanaEMes(null)).toBe("");
    expect(textoDoPendente({ type: "BONUS", direction: "IN", amount: 40, campaign_name: "Natal 2026", expected_on: "2026-12-23" })).toEqual({
      titulo: "Natal 2026",
      detalhe: "bonificação · paga quarta, 23/12",
    });
    expect(textoDoPendente({ type: "BONUS", direction: "IN", amount: 40, status: "LOCKED" })).toEqual({ titulo: "Bonificação", detalhe: "bonificação" });
    expect(textoDoPendente({ type: "DEBT", direction: "OUT", amount: 5 })).toEqual({ titulo: "Dívida com o app", detalhe: "até R$ 5 abatidos por serviço" });
    expect(textoDoPendente({ type: "COUPON_REFUND", direction: "IN", amount: 8, expected_on: "2026-12-23" }).detalhe).toBe("serviço · paga quarta, 23/12");
  });

  it("DEC-531: o que o cliente nao pagou vem com o nome dele; servico de tipo novo nao vira bonificacao", () => {
    const deve = { type: "ATTENDANCE", origin: "SERVICE" as const, direction: "IN" as const, amount: 32.9, status: "CLIENT_OWES" };
    const detalhe = "serviço · o cliente ainda não pagou";
    expect(textoDoPendente({ ...deve, client_first_name: "Carlos" })).toEqual({ titulo: "Carlos", detalhe });
    expect(textoDoPendente({ ...deve, client_first_name: null })).toEqual({ titulo: "Cliente", detalhe });
    expect(textoDoPendente({ ...deve, type: "NOVO" })).toEqual({ titulo: "Serviço", detalhe: "serviço" });
    expect(servicosAReceber([deve])).toEqual({ itens: [deve], total: 32.9 });
  });

  // Corte de R$ 32,90 com multa de R$ 5: o cliente paga R$ 37,90 (DEC-406 e 410).
  const PARTES = [
    { type: "SERVICE", owner: "PROFESSIONAL" as const, amount: 30 },
    { type: "APP_FEE", owner: "APP" as const, amount: 2.9 },
    { type: "PENALTY", owner: "APP" as const, amount: 5 },
  ];

  it("detalhe pelo app: o pago, cada desconto e o que recebeu", () => {
    const d = detalheDaLinha(
      linha({
        title: "Corte", client_first_name: "João", amount: 25, paid_outside: false, paid_amount: 37.9,
        parts: [{ ...PARTES[0], amount: 25 }, PARTES[1], PARTES[2], { type: "DEBT_ABATEMENT", owner: "APP", amount: 5 }],
      })
    );
    expect(d).toEqual({
      titulo: "Corte · João",
      mensagem: "17/12 · pago pelo app",
      linhas: [
        { rotulo: "Cliente pagou", valor: "R$ 37,90" },
        { rotulo: "Taxa do app", valor: "− R$ 2,90" },
        { rotulo: "Multa do cliente (do app)", valor: "− R$ 5,00" },
        { rotulo: "Abatimento da dívida", valor: "− R$ 5,00" },
        { rotulo: "Você recebeu", valor: "R$ 25,00" },
      ],
    });
  });

  it("detalhe por fora: o recebido, a parte dele e a do app; a linha diz pago por fora", () => {
    const l = linha({ title: "Corte", amount: 37.9, paid_outside: true, paid_amount: 37.9, parts: PARTES });
    expect(textoDaLinha(l).detalhe).toBe("17/12 · pago por fora");
    expect(detalheDaLinha(l)?.linhas).toEqual([
      { rotulo: "Recebido", valor: "R$ 37,90" },
      { rotulo: "Sua parte", valor: "R$ 30,00" },
      { rotulo: "Parte do app (foi para a dívida)", valor: "R$ 7,90" },
    ]);
  });

  it("DEC-479: com as partes ja somadas pelo servidor, mostra as dele", () => {
    const l = linha({ paid_outside: true, paid_amount: 37.9, professional_amount: 31, app_amount: 6.9, parts: PARTES });
    expect(detalheDaLinha(l)?.linhas.slice(1).map((x) => x.valor)).toEqual(["R$ 31,00", "R$ 6,90"]);
  });

  it("por fora, sem gateway: tudo e dele e nada vai para a divida (DEC-411)", () => {
    const l = linha({ amount: 37.9, paid_outside: true, paid_amount: 37.9, parts: [{ ...PARTES[0], amount: 37.9 }] });
    expect(detalheDaLinha(l)?.linhas).toEqual([
      { rotulo: "Recebido", valor: "R$ 37,90" },
      { rotulo: "Sua parte", valor: "R$ 37,90" },
    ]);
  });

  it("cupom com multa, pelo app: recebe o que sobra e a diferenca fica a receber (DEC-412)", () => {
    const d = detalheDaLinha(
      linha({
        amount: 25.91, paid_outside: false, paid_amount: 27.9,
        parts: [{ ...PARTES[0], amount: 25.91 }, { ...PARTES[1], amount: 1.99 }],
      })
    );
    expect(d?.linhas).toEqual([
      { rotulo: "Cliente pagou", valor: "R$ 27,90" },
      { rotulo: "Taxa do app", valor: "− R$ 1,99" },
      { rotulo: "Você recebeu", valor: "R$ 25,91" },
    ]);
    const falta = { type: "COUPON_REFUND", direction: "IN" as const, amount: 4.09, expected_on: "2026-12-23" };
    expect(textoDoPendente(falta)).toEqual({ titulo: "Reembolso do cupom", detalhe: "serviço · paga quarta, 23/12" });
  });

  it("repasse cancelado pelo Asaas: saida com o motivo do servidor, sem detalhe (DEC-415)", () => {
    const l = linha({ type: "SPLIT_CANCELED", direction: "OUT", amount: 30, title: "Corte", reason: "motivo do servidor" });
    expect(textoDaLinha(l)).toEqual({ titulo: "Corte", detalhe: "17/12 · motivo do servidor" });
    expect(textoDaLinha({ ...l, title: null, reason: null })).toEqual({ titulo: "Serviço", detalhe: "17/12 · cancelada pelo próprio Asaas" });
    expect(valorComSinal(l.direction, l.amount)).toBe("− R$ 30,00");
    expect(detalheDaLinha(l)).toBeNull();
  });

  it("parte nova do servidor: aparece como parte do app", () => {
    const d = detalheDaLinha(linha({ paid_amount: 10, amount: 8, parts: [{ type: "NOVA", owner: "APP", amount: 2 }] }));
    expect(d?.linhas[1]).toEqual({ rotulo: "Parte do app", valor: "− R$ 2,00" });
  });

  it("sem as partes, ou outra linha: sem detalhe", () => {
    expect(detalheDaLinha(linha({}))).toBeNull();
    expect(detalheDaLinha(linha({ parts: PARTES }))).toBeNull();
    expect(detalheDaLinha(linha({ type: "BONUS", paid_amount: 5, parts: PARTES }))).toBeNull();
  });
});

describe("servicosAReceber (DEC-477 e 479)", () => {
  const pendente = (p: Partial<Pendente>): Pendente => ({ type: "COUPON_REFUND", origin: "SERVICE", direction: "IN", amount: 0, ...p });

  it("a soma das linhas é o total, ao centavo", () => {
    const r = servicosAReceber([0, 0.01, 7.1, 23.9, 1280].map((amount) => pendente({ amount })));
    expect(r.itens).toHaveLength(5);
    expect(r.total).toBe(1311.01);
  });

  it("bonificação e dívida ficam fora", () => {
    const r = servicosAReceber([
      pendente({ amount: 7.1 }),
      pendente({ type: "BONUS", origin: "BONUS", amount: 5 }),
      pendente({ type: "DEBT", direction: "OUT", amount: 2.9 }),
    ]);
    expect(r).toEqual({ total: 7.1, itens: [pendente({ amount: 7.1 })] });
  });
});

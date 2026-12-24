import { api } from "@lib/api";
import type { Campanha } from "@lib/campanhas";
import { datasDoPeriodo, type Pendente } from "@lib/saldo";
import {
  bonificacaoDoServidor,
  buscarBonificacao,
  estadoAberto,
  estadoPago,
  montarBonificacao,
  pagoNoPeriodo,
  periodoDaCampanha,
  quandoChega,
  recebidoNoPeriodo,
  type PremioDaBonificacao,
} from "@lib/minhaBonificacao";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() } }));
const get = api.get as jest.Mock;

const AGORA = new Date("2026-12-23T15:00:00Z");
let n = 0;
const premio = (p: Partial<PremioDaBonificacao>): PremioDaBonificacao => ({
  credit_id: `c${++n}`,
  campaign_id: "verao",
  campaign_name: "Verão 2026",
  amount: "5.00",
  status: "LOCKED",
  attendance_id: `a${n}`,
  test: false,
  ...p,
});
const campanha = (c: Partial<Campanha>) => ({ id: "verao", name: "Verão 2026", type: "REFERRAL_BONUS", ...c }) as Campanha;

describe("montarBonificacao", () => {
  it("soma o a receber de todas as campanhas", () => {
    const b = montarBonificacao(
      [
        premio({ status: "TO_PAY", amount: 40 }),
        premio({ status: "PAID", amount: "36.50", paid_at: "2026-12-16T12:00:00Z" }),
        premio({ campaign_id: "indique", campaign_name: "Indique e ganhe", amount: 8.2 }),
      ],
      [],
      [],
      AGORA
    );
    expect(b).toMatchObject({ aReceber: 48.2 });
    expect(b.campanhas.map((c) => [c.nome, c.aberto, c.pago])).toEqual([
      ["Verão 2026", 40, 36.5],
      ["Indique e ganhe", 8.2, 0],
    ]);
  });

  it("não perde centavo na soma", () => {
    expect(montarBonificacao([premio({ amount: 0.1 }), premio({ amount: 0.2 })], [], [], AGORA).aReceber).toBe(0.3);
  });

  it("prêmio de teste não é dinheiro", () => {
    expect(montarBonificacao([premio({ test: true })], [], [], AGORA)).toEqual({ aReceber: 0, campanhas: [] });
  });

  it("junta os pagamentos do mesmo dia, do mais novo ao mais antigo, no dia de Brasília", () => {
    const [c] = montarBonificacao(
      [
        premio({ status: "PAID", paid_at: "2026-12-09T12:00:00Z" }),
        // 01h de 17/12 em UTC ainda é 16/12 em Brasília
        premio({ status: "PAID", paid_at: "2026-12-17T01:00:00Z" }),
        premio({ status: "PAID", paid_at: "2026-12-16T12:00:00Z" }),
      ],
      [],
      [],
      AGORA
    ).campanhas;
    expect(c.pagamentos).toEqual([
      { dia: "2026-12-16", valor: 10 },
      { dia: "2026-12-09", valor: 5 },
    ]);
    expect(estadoPago(c)).toBe("Último pagamento em 16/12");
    expect(quandoChega(c)).toBe("Tudo pago");
  });

  it("pago sem data e campanha sem nome não quebram", () => {
    const [c] = montarBonificacao(
      [premio({ status: "PAID", paid_at: null, campaign_id: null, campaign_name: null as any, amount: "x" })],
      [],
      [],
      AGORA
    ).campanhas;
    expect(c.nome).toBe("Bonificação");
    expect(c.pago).toBe(0);
    expect(estadoPago(c)).toBe("Paga");
  });
});

describe("no período (DEC-478)", () => {
  const b = montarBonificacao(
    [
      premio({ status: "PAID", amount: 1, paid_at: "2026-12-23T12:00:00Z" }),
      premio({ status: "PAID", amount: 2, paid_at: "2026-12-17T12:00:00Z" }),
      premio({ status: "PAID", amount: 4, paid_at: "2026-12-16T12:00:00Z" }),
      premio({ status: "PAID", amount: 8, paid_at: "2026-11-01T12:00:00Z", campaign_id: "prima", campaign_name: "Primavera" }),
    ],
    [],
    [],
    AGORA
  );
  // O primeiro dia do período entra: em 23/12, "7 dias" começa em 17/12.
  it.each([
    ["hoje", 1],
    ["7dias", 3],
    ["30dias", 7],
    ["60dias", 15],
  ] as const)("%s", (periodo, valor) => {
    expect(recebidoNoPeriodo(b, periodo, AGORA)).toBe(valor);
  });

  it("a campanha guarda tudo o que pagou, mesmo fora do período", () => {
    const prima = b.campanhas[1];
    expect(pagoNoPeriodo(prima, "30dias", AGORA)).toBe(0);
    expect(prima.pago).toBe(8);
  });
});

describe("DEC-479: a soma das linhas é o total, ao centavo", () => {
  const VALORES = ["0.00", "0.01", "7.10", "23.90", "1280.00"];
  const emCentavos = (vs: number[]) => vs.reduce((n, v) => n + Math.round(v * 100), 0);

  it("abertas: uma campanha por valor", () => {
    const b = montarBonificacao(VALORES.map((amount, i) => premio({ amount, campaign_id: `c${i}` })), [], [], AGORA);
    expect(b.campanhas.map((c) => c.aberto)).toEqual([0, 0.01, 7.1, 23.9, 1280]);
    expect(b.aReceber).toBe(1311.01);
    expect(emCentavos(b.campanhas.map((c) => c.aberto))).toBe(emCentavos([b.aReceber]));
  });

  it("pagas: os pagamentos somam o pago da campanha e o recebido no período", () => {
    const b = montarBonificacao(
      VALORES.map((amount, i) => premio({ amount, status: "PAID", paid_at: `2026-12-1${i}T12:00:00Z` })),
      [],
      [],
      AGORA
    );
    const [c] = b.campanhas;
    expect(c.pagamentos.map((p) => p.valor)).toEqual([1280, 23.9, 7.1, 0.01, 0]);
    expect(c.pago).toBe(1311.01);
    expect(emCentavos(c.pagamentos.map((p) => p.valor))).toBe(emCentavos([c.pago]));
    expect(recebidoNoPeriodo(b, "30dias", AGORA)).toBe(1311.01);
  });
});

describe("quando chega", () => {
  const um = (p: Partial<PremioDaBonificacao>, pend: Pendente[] = []) => montarBonificacao([premio(p)], [], pend, AGORA).campanhas[0];
  const pendente = (dia: string): Pendente => ({
    type: "BONUS",
    direction: "IN",
    amount: 5,
    attendance_id: "at",
    campaign_name: "Verão 2026",
    expected_on: dia,
  });

  it("travado: juntando, com o número de indicações", () => {
    expect(estadoAberto(um({}))).toBe("Juntando · 1 indicação");
    expect(quandoChega(um({}))).toBe("Juntando");
    expect(estadoAberto(montarBonificacao([premio({}), premio({})], [], [], AGORA).campanhas[0])).toBe("Juntando · 2 indicações");
  });

  it("liberado: a data do balanço do profissional", () => {
    const c = um({ status: "TO_PAY", attendance_id: "at" }, [pendente("2026-12-30")]);
    expect(estadoAberto(c)).toBe("A receber · chega em 30/12");
    expect(quandoChega(c)).toBe("Chega em 30/12");
  });

  it("o expected_on do próprio prêmio vale antes do balanço, e a mais próxima ganha", () => {
    const [c] = montarBonificacao(
      [
        premio({ status: "TO_PAY", expected_on: "2027-01-06" }),
        premio({ status: "TO_PAY", expected_on: "2026-12-30" }),
      ],
      [],
      [],
      AGORA
    ).campanhas;
    expect(c.previsto).toBe("2026-12-30");
  });

  it("sem data, ou com a data já passada: só A receber, sem prometer dia", () => {
    expect(estadoAberto(um({ status: "TO_PAY" }))).toBe("A receber");
    const passada = um({ status: "TO_PAY", attendance_id: "at" }, [pendente("2026-12-16")]);
    expect(estadoAberto(passada)).toBe("A receber");
    expect(quandoChega(passada)).toBe("A receber");
  });
});

describe("periodoDaCampanha", () => {
  it.each([
    [undefined, null],
    [campanha({}), "Sem data para acabar"],
    [campanha({ ends_at: "2026-11-22T12:00:00Z" }), "Encerrada em 22/11/2026"],
    [campanha({ starts_at: "2026-12-01T12:00:00Z", ends_at: "2027-02-28T12:00:00Z" }), "01/12/2026 a 28/02/2027"],
    [campanha({ ends_at: "2027-02-28T12:00:00Z" }), "Até 28/02/2027"],
    [campanha({ ends_at: "nada" }), "Sem data para acabar"],
  ])("%#", (c, esperado) => {
    expect(periodoDaCampanha(c, AGORA)).toBe(esperado);
  });
});

it("o período do próprio prêmio vale para quem não entrou na campanha", () => {
  const com = (p: Partial<PremioDaBonificacao>) => montarBonificacao([premio(p)], [], [], AGORA).campanhas[0].periodo;
  expect(com({ campaign_starts_at: "2026-12-01T12:00:00Z", campaign_ends_at: "2027-02-28T12:00:00Z" })).toBe("01/12/2026 a 28/02/2027");
  expect(com({ campaign_starts_at: "2026-12-01T12:00:00Z", campaign_ends_at: null })).toBe("Sem data para acabar");
  expect(com({})).toBeNull();
});

describe("buscarBonificacao", () => {
  const responder = (rotas: Record<string, unknown>) =>
    get.mockImplementation((url: string) => (url in rotas ? Promise.resolve({ data: rotas[url] }) : Promise.reject(new Error(url))));
  beforeEach(() => get.mockReset());

  // DEC-479: a rota com a conta pronta.
  const PRONTA = {
    total: 58.5,
    open: 40,
    received_in_period: 18.5,
    campaigns: [
      {
        campaign_id: "verao", name: "Verão 2026", starts_at: "2026-12-01T12:00:00Z", ends_at: "2027-02-28T12:00:00Z",
        open: 40, to_receive: 30, pending_release_count: 2, received_in_period: 18.5, received: 25, total_all_time: 65, expected_on: "2026-12-30",
        payments: [{ day: "2026-10-02", amount: 6.5 }, { day: "2026-12-16", amount: 18.5 }],
      },
    ],
  };

  it("com a rota pronta: pede o período e usa só ela", async () => {
    responder({ "/referrals/me/bonus": PRONTA });
    const b = await buscarBonificacao(true, "7dias");
    expect(get.mock.calls).toEqual([["/referrals/me/bonus", { params: datasDoPeriodo("7dias") }]]);
    expect([b.total, b.aReceber, recebidoNoPeriodo(b, "7dias")]).toEqual([58.5, 40, 18.5]);
  });

  it("cada campanha vem com os valores do servidor, e o pagamento mais novo primeiro", () => {
    const [c] = bonificacaoDoServidor(PRONTA, AGORA).campanhas;
    expect(c).toEqual({
      id: "verao", nome: "Verão 2026", aberto: 40, pago: 25, pagoNoPeriodo: 18.5, total: 65, juntando: 2, aReceber: true,
      previsto: "2026-12-30", periodo: "01/12/2026 a 28/02/2027",
      pagamentos: [{ dia: "2026-12-16", valor: 18.5 }, { dia: "2026-10-02", valor: 6.5 }],
    });
    expect(pagoNoPeriodo(c, "hoje", AGORA)).toBe(18.5);
  });

  it("data prevista que já passou não aparece; campanha só travada está juntando", () => {
    const [c] = bonificacaoDoServidor(
      { ...PRONTA, campaigns: [{ ...PRONTA.campaigns[0], expected_on: "2026-12-16", to_receive: 0, payments: null }] },
      AGORA
    ).campanhas;
    expect(c.previsto).toBeNull();
    expect(estadoAberto(c)).toBe("Juntando · 2 indicações");
    expect(bonificacaoDoServidor({ ...PRONTA, campaigns: null }, AGORA).campanhas).toEqual([]);
  });

  it("o dono não chama o balanço, que é só do profissional", async () => {
    responder({ "/referrals/me/credits": [premio({})], "/campaigns/me": [campanha({})] });
    const b = await buscarBonificacao(false, "30dias");
    expect(b.campanhas[0].periodo).toBe("Sem data para acabar");
    expect(get).not.toHaveBeenCalledWith("/professional/me/balance");
  });

  it("sem as campanhas e sem o balanço, a tela segue com os prêmios", async () => {
    responder({ "/referrals/me/credits": [premio({})] });
    const b = await buscarBonificacao(true, "30dias");
    expect(b.aReceber).toBe(5);
    expect(b.campanhas[0].periodo).toBeNull();
    expect(get).toHaveBeenCalledWith("/professional/me/balance");
  });

  it("sem os prêmios o erro sobe: nada de R$ 0,00 falso", async () => {
    responder({ "/campaigns/me": [] });
    await expect(buscarBonificacao(false, "30dias")).rejects.toThrow();
  });

  it("resposta que não é lista vira vazio", async () => {
    responder({ "/referrals/me/credits": null, "/campaigns/me": {}, "/professional/me/balance": {} });
    expect((await buscarBonificacao(true, "30dias")).campanhas).toEqual([]);
  });
});

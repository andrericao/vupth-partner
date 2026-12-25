// posthog-no-app (DEC-490, 493, 495 e 501).
// O que esta guardado no aparelho mora fora dos modulos: sobrevive a "abrir de novo".
const mockGuardado = new Map<string, string>();
const mockAparelho = { temArmazenamento: true, modoSeguro: false };
jest.mock("@lib/aberturas", () => ({
  aguardarAbertura: async () => undefined,
  emModoSeguro: () => mockAparelho.modoSeguro,
}));
jest.mock("@lib/armazenamentoOpcional", () => ({
  lerItem: async (c: string) => (mockAparelho.temArmazenamento ? (mockGuardado.get(c) ?? null) : null),
  gravarItem: async (c: string, v: string) => {
    if (mockAparelho.temArmazenamento) mockGuardado.set(c, v);
    return mockAparelho.temArmazenamento;
  },
  removerItem: async (c: string) => mockGuardado.delete(c),
}));

type Medicao = typeof import("../medicao");
const LIGADA = { ligada: "true", chave: "phc_teste" };
const enviar = jest.fn();
const fetchOriginal = global.fetch;
let m: Medicao;

// Cada teste abre o app de novo: o que fica em memoria some.
const abrirDeNovo = () => {
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    m = require("../medicao");
  });
};
const corpo = (i = 0) => JSON.parse(enviar.mock.calls[i][1].body);

beforeEach(() => {
  mockGuardado.clear();
  Object.assign(mockAparelho, { temArmazenamento: true, modoSeguro: false });
  enviar.mockReset().mockResolvedValue({ ok: true });
  global.fetch = enviar as never;
  abrirDeNovo();
});
afterAll(() => {
  global.fetch = fetchOriginal;
});

describe("medicao", () => {
  it("a lista e a aprovada (DEC-501): mudar aqui exige nova decisao", () => {
    expect(m.EVENTOS).toEqual({
      abriu_o_app: { perfil: ["dono", "profissional", "os_dois", "nenhum"] },
      criou_a_conta: {},
      criou_o_perfil: { tipo: ["profissional", "loja"] },
      entrou_na_loja: { caminho: ["pedido", "convite", "loja_propria"] },
      cadastrou_servico: { primeiro: ["sim", "nao"] },
      comecou_a_trabalhar: { modo: ["fila", "so_agenda"], dia_fechado: ["sim", "nao"] },
      tentou_abrir_a_loja: {
        resultado: ["abriu", "ninguem_trabalhando", "falta_servico", "falta_horario", "dia_fechado", "outro"],
      },
      liberou_a_agenda: { dias: ["1", "2_a_7", "mais_de_7"] },
      respondeu_solicitacao: { resposta: ["aceitou", "recusou"] },
      iniciou_atendimento: { origem: ["app", "sem_app", "agendado"] },
      finalizou_atendimento: {},
      confirmou_pagamento: {},
    });
  });

  it("vem desligada: sem as duas chaves nada sai, e a phx_ (segredo) nao serve", async () => {
    await m.medir("criou_a_conta", {});
    for (const c of [{}, { ligada: "true" }, { chave: "phc_a" }, { ligada: "false", chave: "phc_a" }, { ligada: "true", chave: "phx_a" }]) {
      expect(m.medicaoDisponivel(c)).toBe(false);
      await m.medir("criou_a_conta", {}, c);
    }
    expect(enviar).not.toHaveBeenCalled();
  });

  it("envia o evento sem perfil de pessoa e sem procurar o lugar pelo IP", async () => {
    await m.medir("iniciou_atendimento", { origem: "agendado" }, LIGADA);
    expect(enviar.mock.calls[0][0]).toBe("https://us.i.posthog.com/i/v0/e/");
    expect(corpo()).toEqual({
      api_key: "phc_teste",
      event: "iniciou_atendimento",
      distinct_id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/),
      timestamp: expect.any(String),
      properties: { origem: "agendado", $process_person_profile: false, $geoip_disable: true, app: "partner" },
    });
  });

  it("DEC-529: todo evento da lista diz que veio do Partner, e a tela nao escolhe o app", async () => {
    for (const [nome, campos] of Object.entries(m.EVENTOS)) {
      const dados = Object.fromEntries(Object.entries(campos).map(([c, opcoes]) => [c, (opcoes as readonly string[])[0]]));
      await m.medir(nome as never, dados as never, LIGADA);
      await m.medir(nome as never, { ...dados, app: "client" } as never, LIGADA);
    }
    expect(enviar).toHaveBeenCalledTimes(Object.keys(m.EVENTOS).length);
    enviar.mock.calls.forEach((_c, i) => expect(corpo(i).properties.app).toBe("partner"));
  });

  it.each([
    ["evento fora da lista", "viu_o_saldo", {}],
    ["nome herdado de objeto", "toString", {}],
    ["campo a mais", "criou_a_conta", { email: "a@b.c" }],
    ["campo faltando", "comecou_a_trabalhar", { modo: "fila" }],
    ["opcao fora da lista", "cadastrou_servico", { primeiro: "Corte" }],
  ])("nao envia: %s", async (_caso, nome, dados) => {
    await m.medir(nome as never, dados as never, LIGADA);
    expect(enviar).not.toHaveBeenCalled();
  });

  it("o codigo do aparelho e o mesmo ao reabrir, e troca ao sair da conta", async () => {
    await m.medir("criou_a_conta", {}, LIGADA);
    abrirDeNovo();
    await m.medir("criou_a_conta", {}, LIGADA);
    expect(corpo(1).distinct_id).toBe(corpo(0).distinct_id);

    await m.trocarIdentificador();
    await m.medir("criou_a_conta", {}, LIGADA);
    expect(corpo(2).distinct_id).not.toBe(corpo(0).distinct_id);
    abrirDeNovo();
    await m.medir("criou_a_conta", {}, LIGADA);
    expect(corpo(3).distinct_id).toBe(corpo(2).distinct_id);
  });

  it("dois eventos juntos na primeira abertura levam o mesmo codigo", async () => {
    await Promise.all([m.medir("criou_a_conta", {}, LIGADA), m.medir("finalizou_atendimento", {}, LIGADA)]);
    expect(corpo(0).distinct_id).toBe(corpo(1).distinct_id);
  });

  it("vem ligada para a pessoa; desligar para o envio, vale ao reabrir e liga de novo", async () => {
    expect(await m.medicaoLigadaPelaPessoa()).toBe(true);
    expect(await m.ligarMedicao(false)).toBe(true);
    await m.medir("criou_a_conta", {}, LIGADA);
    abrirDeNovo();
    expect(await m.medicaoLigadaPelaPessoa()).toBe(false);
    await m.medir("criou_a_conta", {}, LIGADA);
    expect(enviar).not.toHaveBeenCalled();

    await m.ligarMedicao(true);
    await m.medir("criou_a_conta", {}, LIGADA);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("aparelho sem o armazenamento: a escolha vale ate fechar o app", async () => {
    mockAparelho.temArmazenamento = false;
    expect(await m.ligarMedicao(false)).toBe(false);
    await m.medir("criou_a_conta", {}, LIGADA);
    expect(enviar).not.toHaveBeenCalled();
  });

  it("sem rede: nao lanca", async () => {
    enviar.mockRejectedValue(new Error("rede"));
    await expect(m.medir("confirmou_pagamento", {}, LIGADA)).resolves.toBeUndefined();
  });

  it("no modo seguro nada sai", async () => {
    mockAparelho.modoSeguro = true;
    await m.medir("criou_a_conta", {}, LIGADA);
    expect(enviar).not.toHaveBeenCalled();
  });
});

import {
  composicaoDoAtendimento,
  contaDoServidor,
  comTaxasRiscadas,
  somaDasContas,
  servicosComPrecoAntigo,
  avisoDoPrecoAntigo,
  voceRecebeDaConta,
  type Composicao,
} from "@lib/composicao";

// explicar-o-relatorio (PAR-18) e relatorio-todas-as-linhas (DEC-54, DEC-55).
const CORTE = { id: "s1", customName: "Corte", price: 53.9, pro_receives: 50, base_price: 50 };
const BARBA = { id: "s2", customName: "Barba", price: 31.9, pro_receives: 30, base_price: 30 };
const ANTIGO = { id: "s3", customName: "Asadelta", price: 53.9, pro_receives: null, base_price: null };

/** A prova real: as linhas somam o que o cliente pagou, sem sobra. */
function fecha(c: Composicao): number {
  return Math.round((c.voceRecebeu + c.empresaDePagamento + c.app + c.arredondamento + c.outros) * 100) / 100;
}

describe("composicaoDoAtendimento", () => {
  it("o exemplo do Andre (DEC-91): 53,90 = 50,00 + 2,11 + 1,08 + 0,71", () => {
    const c = composicaoDoAtendimento({ totalValue: 53.9, services: [{ id: "s1", customName: "Corte" }] }, [CORTE]);
    expect(c).toEqual({
      clientePagou: 53.9,
      voceRecebeu: 50,
      empresaDePagamento: 2.11,
      app: 1.08,
      arredondamento: 0.71,
      outros: 0,
      estimados: [],
    });
    expect(fecha(c)).toBe(53.9);
  });

  // contas-na-tela (DEC-315): o atendimento da bateria Maestro (06_meu_dia), R$ 30 digitados.
  it("o atendimento do Maestro: 32,90 = 30,00 + 1,99 + 0,66 + 0,25", () => {
    const servico = { id: "s9", customName: "Corte", price: 32.9, pro_receives: 30, base_price: 30 };
    const c = composicaoDoAtendimento({ totalValue: 32.9, services: [{ id: "s9", customName: "Corte" }] }, [servico]);
    expect(c).toEqual({
      clientePagou: 32.9,
      voceRecebeu: 30,
      empresaDePagamento: 1.99,
      app: 0.66,
      arredondamento: 0.25,
      outros: 0,
      estimados: [],
    });
    expect(fecha(c)).toBe(32.9);
  });

  it("dois servicos e uma multa: a multa vira outros e a conta fecha", () => {
    const c = composicaoDoAtendimento(
      {
        totalValue: 88.8,
        services: [
          { id: "s1", customName: "Corte" },
          { id: "s2", customName: "Barba" },
        ],
      },
      [CORTE, BARBA]
    );
    expect(c.voceRecebeu).toBe(80);
    expect(c.outros).toBe(3);
    // DEC-91, por servico: 2,11 (53,90) + 1,99 (o fixo do Pix em 31,90)
    expect(c.empresaDePagamento).toBe(4.1);
    expect(c.app).toBe(1.72);
    expect(fecha(c)).toBe(88.8);
  });

  it("preco antigo: a parte do profissional e estimada, e a conta fecha", () => {
    const c = composicaoDoAtendimento({ totalValue: 53.9, services: [{ id: "s3", customName: "Asadelta" }] }, [ANTIGO]);
    expect(c.voceRecebeu).toBe(50.71); // 53,90 - 2,11 - 1,08
    expect(c.arredondamento).toBe(0);
    expect(c.estimados).toEqual(["Asadelta"]);
    expect(fecha(c)).toBe(53.9);
  });

  it("servico apagado: o preco dele e o resto do total; estimado e sem outros", () => {
    const c = composicaoDoAtendimento(
      {
        totalValue: 85.8,
        services: [
          { id: "s1", customName: "Corte" },
          { id: "sx", customName: "Apagado" },
        ],
      },
      [CORTE]
    );
    expect(c.outros).toBe(0);
    expect(c.estimados).toEqual(["Apagado"]);
    expect(fecha(c)).toBe(85.8);
  });

  it("total menor que o preco conhecido: sem outros negativo", () => {
    const c = composicaoDoAtendimento(
      { totalValue: 40, services: [{ id: "s1", customName: "Corte" }, { id: "sx", customName: "X" }] },
      [CORTE]
    );
    expect(c.outros).toBe(0);
    expect(fecha(c)).toBe(40);
  });
});

describe("somaDasContas", () => {
  it("o total do periodo e a soma das linhas, e fecha", () => {
    const a = composicaoDoAtendimento({ totalValue: 53.9, services: [{ id: "s1", customName: "Corte" }] }, [CORTE]);
    const b = composicaoDoAtendimento({ totalValue: 53.9, services: [{ id: "s3", customName: "Asadelta" }] }, [ANTIGO]);
    const s = somaDasContas([a, b, b]);
    expect(s.clientePagou).toBe(161.7);
    expect(s.voceRecebeu).toBe(151.42);
    expect(s.estimados).toEqual(["Asadelta"]);
    expect(fecha(s)).toBe(161.7);
  });

  it("sem atendimentos: tudo zero", () => {
    expect(somaDasContas([])).toEqual({
      clientePagou: 0,
      voceRecebeu: 0,
      empresaDePagamento: 0,
      app: 0,
      arredondamento: 0,
      outros: 0,
      estimados: [],
    });
  });
});

describe("preco antigo", () => {
  it("lista os servicos sem a divisao", () => {
    expect(servicosComPrecoAntigo([CORTE, ANTIGO, { id: "s4", price: 10 }])).toEqual(["Asadelta"]);
  });

  it("a faixa diz qual servico e como atualizar", () => {
    expect(avisoDoPrecoAntigo([])).toBeNull();
    expect(avisoDoPrecoAntigo(["Asadelta"])).toBe(
      "O serviço Asadelta está com preço antigo: a sua parte nesses atendimentos é estimada. Para atualizar: Perfil → Meus serviços → Editar → Salvar."
    );
    expect(avisoDoPrecoAntigo(["A", "B", "C"])).toContain("Os serviços A, B e C estão");
  });
});

describe("voceRecebeDaConta (voce-recebe-com-a-chave-desligada)", () => {
  const conta = (over: Partial<Composicao> = {}): Composicao => ({
    clientePagou: 52.9,
    voceRecebeu: 50,
    empresaDePagamento: 1.99,
    app: 1.06,
    arredondamento: -0.15,
    outros: 0,
    estimados: [],
    ...over,
  });

  it("chave ligada: o valor declarado", () => {
    expect(voceRecebeDaConta(conta(), true)).toBe(50);
  });

  it("chave desligada: o total que o cliente pagou", () => {
    expect(voceRecebeDaConta(conta(), false)).toBe(52.9);
  });

  it("chave desligada: multa e ajuste ficam na linha deles", () => {
    expect(voceRecebeDaConta(conta({ clientePagou: 57.9, outros: 5 }), false)).toBe(52.9);
  });
});

describe("contaDoServidor (valor-mostrado-e-o-da-rota, DEC-479)", () => {
  const parcelas = {
    client_total: 37.4,
    receives: 30,
    gateway_fee: 1.99,
    app_fee: 0.66,
    rounding_fee: 0.25,
    without_split_value: 0,
    without_split_count: 0,
    penalty: 5,
    fit_in_extra: 1.5,
    discount: 2,
  };

  it("mostra os valores do servidor ao centavo, e a conta fecha", () => {
    const c = contaDoServidor(parcelas)!;
    expect(c).toEqual({
      clientePagou: 37.4,
      voceRecebeu: 30,
      empresaDePagamento: 1.99,
      app: 0.66,
      arredondamento: 0.25,
      outros: 4.5,
      estimados: [],
    });
    expect(fecha(c)).toBe(37.4);
    expect(voceRecebeDaConta(c, true)).toBe(30);
  });

  it("taxa desligada: recebe o preço inteiro, sem as taxas, e o adicional fica em outros", () => {
    const c = contaDoServidor({ ...parcelas, receives: 32.9, gateway_fee: 0, app_fee: 0, rounding_fee: 0 })!;
    expect(voceRecebeDaConta(c, false)).toBe(32.9);
    expect(fecha(c)).toBe(37.4);
  });

  it("sem as parcelas, ou com serviço de preço antigo, não há conta do servidor", () => {
    expect(contaDoServidor(undefined)).toBeNull();
    expect(contaDoServidor(null)).toBeNull();
    expect(contaDoServidor({ ...parcelas, without_split_value: 32.9, without_split_count: 1 })).toBeNull();
  });
});

describe("comTaxasRiscadas (DEC-166 com a conta do servidor)", () => {
  const conta = (over: Partial<Composicao> = {}): Composicao => ({
    clientePagou: 32.9,
    voceRecebeu: 30,
    empresaDePagamento: 1.99,
    app: 0.66,
    arredondamento: 0.25,
    outros: 0,
    estimados: [],
    ...over,
  });
  const zerada = conta({ voceRecebeu: 32.9, empresaDePagamento: 0, app: 0, arredondamento: 0 });

  it("taxa desligada: o dinheiro é o do servidor, e as três taxas riscadas seguem com o valor de hoje", () => {
    const c = comTaxasRiscadas(zerada, conta({ clientePagou: 99, voceRecebeu: 88, outros: 7 }), false)!;
    expect(c).toEqual({ ...zerada, empresaDePagamento: 1.99, app: 0.66, arredondamento: 0.25 });
    expect(voceRecebeDaConta(c, false)).toBe(32.9);
  });

  it("taxa desligada e histórico incompleto: sem conta, fica o resumo", () => {
    expect(comTaxasRiscadas(zerada, null, false)).toBeNull();
  });

  it("taxa ligada, ou atendimento que teve taxa: tudo do servidor", () => {
    expect(comTaxasRiscadas(zerada, conta(), true)).toBe(zerada);
    const comTaxa = conta();
    expect(comTaxasRiscadas(comTaxa, conta({ app: 9 }), false)).toBe(comTaxa);
  });

  it("servidor sem as parcelas: a conta do app", () => {
    const doApp = conta();
    expect(comTaxasRiscadas(null, doApp, false)).toBe(doApp);
    expect(comTaxasRiscadas(null, null, true)).toBeNull();
  });
});

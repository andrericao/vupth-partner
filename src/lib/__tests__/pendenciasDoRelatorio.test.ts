import {
  resumoDePendencias,
  linhaDoCorte,
  horaDoCorte,
  partesDoCorte,
  recebidoDoRelatorio,
} from "@lib/pendenciasDoRelatorio";

// relatorio-com-pendencias (DEC-109; Backend de0af2e).
const BASE = { totalAttendances: 2, totalRevenue: 60, avgDurationMinutes: 20, topService: null };

describe("pendenciasDoRelatorio", () => {
  it("backend antigo, sem os campos: sem secao", () => {
    expect(resumoDePendencias(null)).toBeNull();
    expect(resumoDePendencias(undefined)).toBeNull();
    expect(resumoDePendencias(BASE)).toBeNull();
  });

  it("o resumo do periodo: recebe, taxas, divida e a de teste a parte", () => {
    const r = resumoDePendencias({
      ...BASE,
      receives_total: 54,
      fees_total: 6,
      pending_debt_total: 2.9,
      pending_debt_simulated_total: 0,
    });
    expect(r).toEqual({ recebe: 54, taxas: 6, divida: 2.9, simulada: 0, abatido: 0 });
    expect(resumoDePendencias({ ...BASE, receives_total: "10" as any, pending_debt_simulated_total: 5.8 })).toEqual({
      recebe: 10,
      taxas: null,
      divida: 0,
      simulada: 5.8,
      abatido: 0,
    });
  });

  it("a linha do corte traz so o que vier; divida real vence a de teste", () => {
    expect(linhaDoCorte({ attendance_id: "a", receives: 27, fees: 3, pending_debt: 2.9 })).toBe(
      "Recebe R$ 27,00 · Taxas R$ 3,00 · Dívida R$ 2,90"
    );
    expect(linhaDoCorte({ attendance_id: "b", receives: 27, fees: 3, pending_debt: 0, pending_debt_simulated: 2.9 })).toBe(
      "Recebe R$ 27,00 · Taxas R$ 3,00 · Dívida R$ 2,90 (teste)"
    );
    expect(linhaDoCorte({ attendance_id: "c", receives: null, fees: null })).toBe("");
  });

  // voce-recebe-com-a-chave-desligada (DEC-186): desde o Backend 1db8ba8, `receives` e `netRevenue`
  // ja seguem a chave. O app mostra o que vem, sem somar as taxas.
  it("a linha do corte mostra o receives do Backend, sem somar as taxas", () => {
    expect(partesDoCorte({ attendance_id: "a", receives: 53.9, fees: 3.9, total_value: 53.9 })[0].texto).toBe(
      "Recebe R$ 53,90"
    );
    expect(partesDoCorte({ attendance_id: "b", receives: 50, fees: 2.9 })[0].texto).toBe("Recebe R$ 50,00");
  });

  it("o numero do topo sem a conta do periodo e o netRevenue (sem ele, o total)", () => {
    expect(recebidoDoRelatorio({ ...BASE, netRevenue: 53.9, fees_total: 3.9 })).toBe(53.9);
    expect(recebidoDoRelatorio({ ...BASE, netRevenue: 54, fees_total: 6 })).toBe(54);
    expect(recebidoDoRelatorio(BASE)).toBe(60);
    expect(recebidoDoRelatorio(null)).toBe(0);
  });

  it("a hora do corte", () => {
    expect(horaDoCorte({ finished_at: new Date(2026, 9, 23, 14, 5).toISOString() })).toBe("14:05");
    expect(horaDoCorte({ finished_at: null })).toBe("");
    expect(horaDoCorte({ finished_at: "lixo" })).toBe("");
  });
});

describe("abatimento-na-divida (DEC-343)", () => {
  it("o total ja desconta o abatimento: a tela mostra a divida e o abatido a parte", () => {
    const r = resumoDePendencias({
      ...BASE,
      pending_debt_total: -2.1,
      cuts: [
        { attendance_id: "a1", pending_debt: 2.9 },
        { attendance_id: "a2", pending_debt: -5 },
        { attendance_id: "a3", pending_debt: null },
      ],
    } as any);
    expect(r).toMatchObject({ divida: 2.9, abatido: 5 });
  });

  it("sem cortes abatidos, nada muda", () => {
    const r = resumoDePendencias({ ...BASE, pending_debt_total: 2.9, cuts: [{ attendance_id: "a1", pending_debt: 2.9 }] } as any);
    expect(r).toMatchObject({ divida: 2.9, abatido: 0 });
  });

  it("o corte pago pelo Asaas diz quanto abateu", () => {
    expect(linhaDoCorte({ attendance_id: "a", receives: 25, pending_debt: -5 })).toBe(
      "Recebe R$ 25,00 · Abatido da dívida R$ 5,00"
    );
  });
});

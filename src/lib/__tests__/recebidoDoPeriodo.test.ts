import {
  aReceberDoPeriodo,
  clientesPagaram,
  foiRecebido,
  fraseAReceber,
  parcelasRecebidas,
  recebidoDoRelatorio,
} from "../recebidoDoPeriodo";
import type { ParcelasDoServidor } from "@store/professional.store";

const parcelas = (v: number): ParcelasDoServidor => ({
  client_total: v, receives: v, gateway_fee: 0, app_fee: 0, rounding_fee: 0,
  without_split_value: 0, without_split_count: 0, penalty: 0, fit_in_extra: 0, discount: 0,
});
const BASE = { totalAttendances: 2, totalRevenue: 60, avgDurationMinutes: 20, topService: null };
const UM_DE_CADA = {
  ...BASE,
  netRevenue: 60,
  receives_total: 40,
  parcels_total: parcelas(60),
  parcels_paid_total: parcelas(40),
  paymentPendingCount: 1,
  paymentPendingValue: 20,
  cuts: [{ attendance_id: "pago", received: true }, { attendance_id: "deve", received: false }],
};

describe("recebido, salvo o Não recebi (DEC-531)", () => {
  it("um recebido e um não: Você recebeu soma só o recebido, e o resto fica a receber", () => {
    expect(parcelasRecebidas(UM_DE_CADA)?.receives).toBe(40);
    expect(recebidoDoRelatorio(UM_DE_CADA)).toBe(40);
    expect(clientesPagaram(UM_DE_CADA)).toBe(40);
    expect(aReceberDoPeriodo(UM_DE_CADA)).toEqual({ valor: 20, quantos: 1, nadaRecebido: false });
    expect([foiRecebido(UM_DE_CADA, "pago"), foiRecebido(UM_DE_CADA, "deve")]).toEqual([true, false]);
  });

  it("nada recebido: a tela troca Você recebeu por A receber", () => {
    const r = { ...UM_DE_CADA, cuts: [{ attendance_id: "deve", received: false }], receives_total: 0, totalRevenue: 20 };
    expect(aReceberDoPeriodo(r)).toEqual({ valor: 20, quantos: 1, nadaRecebido: true });
  });

  it("tudo recebido, ou nenhum atendimento: nada a receber", () => {
    const tudo = { ...UM_DE_CADA, paymentPendingCount: 0, cuts: [{ attendance_id: "pago", received: true }] };
    expect(aReceberDoPeriodo(tudo)).toBeNull();
    expect(aReceberDoPeriodo({ ...BASE, cuts: [] })).toBeNull();
    expect(aReceberDoPeriodo(null)).toBeNull();
  });

  it("servidor antigo, sem `received`: tudo conta, como antes", () => {
    const antigo = { ...UM_DE_CADA, netRevenue: 54, cuts: [{ attendance_id: "deve" }] };
    expect(parcelasRecebidas(antigo)?.receives).toBe(60);
    expect(recebidoDoRelatorio(antigo)).toBe(54);
    expect(clientesPagaram(antigo)).toBe(60);
    expect(aReceberDoPeriodo(antigo)).toBeNull();
    expect(foiRecebido(antigo, "deve")).toBe(true);
    expect(recebidoDoRelatorio(BASE)).toBe(60);
    expect(recebidoDoRelatorio(null)).toBe(0);
    expect(parcelasRecebidas(null)).toBeNull();
  });

  it("a frase concorda com a quantidade", () => {
    expect(fraseAReceber("R$ 20,00", 1)).toBe("Mais R$ 20,00 a receber, de 1 atendimento.");
    expect(fraseAReceber("R$ 40,00", 2)).toBe("Mais R$ 40,00 a receber, de 2 atendimentos.");
  });
});

import { api } from "@lib/api";
import { buscarDadosDaFila, linhaDaSaida, resumoDaFila, type DadosDaFila } from "../dadosDaFila";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() } }));

const respostas = { OK: 2, NEED_TIME: 0, PASS_TURN: 1, LEFT: 0, VACANCY_TAKEN: 0, NO_RESPONSE: 3 };
const saida = (extra: any = {}) => ({
  attendance_id: "a1",
  left_at: new Date(2026, 11, 10, 14, 5).toISOString(),
  by: "CLIENT" as const,
  waited_minutes: 20,
  expected_start: null,
  position: 2,
  ...extra,
});
const base = (extra: Partial<DadosDaFila> = {}): DadosDaFila => ({
  position_shown: true,
  left: { total: 3, by_client: 2, by_professional: 1, avg_waited_minutes: 17.6, items: [saida()] },
  sudden_drop: { total: 6, responses: respostas },
  forecast: { attendances: 8, avg_changes: 2.25, first_error_avg_minutes: 12, last_error_avg_minutes: 4.4 },
  ...extra,
});

describe("dadosDaFila", () => {
  it("busca com o periodo", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: base() });
    await buscarDadosDaFila("2026-12-01", "2026-12-10");
    expect(api.get).toHaveBeenCalledWith("/professional/me/reports/queue", {
      params: { dateFrom: "2026-12-01", dateTo: "2026-12-10" },
    });
  });

  it("linha da saida: quem tirou, espera e posicao so se visivel", () => {
    expect(linhaDaSaida(saida(), true)).toBe("10/12 14:05 · saiu sozinho depois de 20 min · era o 2º");
    expect(linhaDaSaida(saida({ by: "PROFESSIONAL", waited_minutes: null }), false)).toBe("10/12 14:05 · você tirou");
    expect(linhaDaSaida(saida({ left_at: "x", position: null }), true)).toBe("— · saiu sozinho depois de 20 min");
  });

  it("resumo completo", () => {
    const r = resumoDaFila(base())!;
    expect(r.saidas).toBe("3 saídas: 2 por conta do cliente, 1 por você.");
    expect(r.esperaMedia).toBe("Esperaram 18 min em média antes de sair.");
    expect(r.ultimas).toHaveLength(1);
    expect(r.quedas).toBe("6 quedas avisadas");
    expect(r.respostas).toEqual(["Tudo bem: 2", "Passou a vez: 1", "Sem resposta: 3"]);
    expect(r.previsao).toBe("8 atendimentos; a previsão mudou 2,3 vezes em média.");
    expect(r.erro).toBe("Erro médio: 12 min na primeira previsão, 4 min na última.");
  });

  it("singular e nulos", () => {
    const r = resumoDaFila(
      base({
        left: { total: 1, by_client: 1, by_professional: 0, avg_waited_minutes: null, items: [] },
        sudden_drop: { total: 1, responses: { ...respostas, OK: 0, PASS_TURN: 0, NO_RESPONSE: 1 } },
        forecast: { attendances: 1, avg_changes: null, first_error_avg_minutes: null, last_error_avg_minutes: 3 },
      })
    )!;
    expect(r.saidas).toBe("1 saída: 1 por conta do cliente, 0 por você.");
    expect(r.esperaMedia).toBeNull();
    expect(r.quedas).toBe("1 queda avisada");
    expect(r.previsao).toBe("1 atendimento.");
    expect(r.erro).toBeNull();
  });

  it("sem nada no periodo: null", () => {
    expect(resumoDaFila(undefined)).toBeNull();
    expect(
      resumoDaFila(
        base({
          left: { total: 0, by_client: 0, by_professional: 0, avg_waited_minutes: null, items: [] },
          sudden_drop: { total: 0, responses: respostas },
          forecast: { attendances: 0, avg_changes: null, first_error_avg_minutes: null, last_error_avg_minutes: null },
        })
      )
    ).toBeNull();
    expect(resumoDaFila({ position_shown: false } as any)).toBeNull();
  });

  it("so previsao: saidas e quedas nulas", () => {
    const r = resumoDaFila({ position_shown: false, forecast: { attendances: 2 } } as any)!;
    expect(r.saidas).toBeNull();
    expect(r.quedas).toBeNull();
    expect(r.ultimas).toEqual([]);
    expect(r.respostas).toEqual([]);
    expect(r.previsao).toBe("2 atendimentos.");
  });
});

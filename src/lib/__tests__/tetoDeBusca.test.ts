import { passaDoTeto, AVISO_DO_TETO, PAGINA_DO_HISTORICO, TETO_EM_MESES } from "../tetoDeBusca";

// teto-de-busca-12-meses (Andre 13/11; Backend 39461dc): a mesma conta do SearchPeriod.check.
describe("passaDoTeto", () => {
  it("ate 12 meses cabe; um dia a mais passa", () => {
    expect(passaDoTeto("2025-11-13", "2026-11-13")).toBe(false);
    expect(passaDoTeto("2025-11-13", "2026-11-14")).toBe(true);
    expect(passaDoTeto("2026-11-01", "2026-11-13")).toBe(false);
    expect(passaDoTeto("2020-01-01", "2026-11-13")).toBe(true);
  });

  it("29/02 mais 12 meses vira 28/02, como o plusMonths do servidor", () => {
    expect(passaDoTeto("2024-02-29", "2025-02-28")).toBe(false);
    expect(passaDoTeto("2024-02-29", "2025-03-01")).toBe(true);
  });

  it("data torta nao passa (quem valida a data e a tela)", () => {
    expect(passaDoTeto("13/11/2025", "2026-11-14")).toBe(false);
    expect(passaDoTeto("2020-01-01", "")).toBe(false);
  });

  it("o aviso manda ao Suporte e a pagina e de 25", () => {
    expect(AVISO_DO_TETO).toBe("Até 12 meses por consulta. Para períodos maiores, peça ao Suporte.");
    expect(PAGINA_DO_HISTORICO).toBe(25);
    expect(TETO_EM_MESES).toBe(12);
  });
});

import { mesesDaJanela, rotuloDeUmMes, rotuloDoMes, semanasDoMes } from "../mesDaAgenda";

describe("rotuloDoMes", () => {
  it("um mes so", () => {
    expect(rotuloDoMes(["2026-11-02", "2026-11-30"])).toBe("Novembro de 2026");
  });
  it("dois meses do mesmo ano", () => {
    expect(rotuloDoMes(["2026-11-20", "2026-12-05"])).toBe("Novembro e dezembro de 2026");
  });
  it("virada de ano", () => {
    expect(rotuloDoMes(["2027-01-03", "2026-12-20"])).toBe("Dezembro de 2026 e janeiro de 2027");
  });
  it("sem dias, sem rotulo", () => {
    expect(rotuloDoMes([])).toBeNull();
  });
});

describe("calendario de um mes (calendario-abrir-agenda)", () => {
  it("rotulo de um mes", () => {
    expect(rotuloDeUmMes({ ano: 2026, mes: 10 })).toBe("Novembro de 2026");
  });
  it("meses da janela, com virada de ano", () => {
    expect(mesesDaJanela("2026-11-01", "2026-12-01")).toEqual([{ ano: 2026, mes: 10 }, { ano: 2026, mes: 11 }]);
    expect(mesesDaJanela("2026-12-15", "2027-01-14")).toEqual([{ ano: 2026, mes: 11 }, { ano: 2027, mes: 0 }]);
    expect(mesesDaJanela("2026-11-01", "2026-11-30")).toEqual([{ ano: 2026, mes: 10 }]);
  });
  it("novembro de 2026: do 1 (domingo) ao 30, semanas de 7 casas", () => {
    const semanas = semanasDoMes({ ano: 2026, mes: 10 });
    expect(semanas.every((s) => s.length === 7)).toBe(true);
    expect(semanas[0][0]).toBe("2026-11-01");
    const dias = semanas.flat().filter(Boolean);
    expect(dias).toHaveLength(30);
    expect(dias[29]).toBe("2026-11-30");
  });
  it("dezembro de 2026 comeca na terca: duas casas vazias antes", () => {
    const semanas = semanasDoMes({ ano: 2026, mes: 11 });
    expect(semanas[0].slice(0, 3)).toEqual([null, null, "2026-12-01"]);
  });
});

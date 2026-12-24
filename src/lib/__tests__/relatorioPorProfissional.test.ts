import { linhasPorProfissional } from "@lib/relatorioPorProfissional";

const vivo = (id: string) => ({ id, name: id, specialty: "BARBER", queue_count: 2, estimated_wait_minutes: 30 });
const periodo = (id: string, revenue: number) => ({ id, name: id, revenue, attendances: 1, netRevenue: revenue });

describe("linhasPorProfissional (relatorio-esconde-quem-saiu)", () => {
  it("quem saiu da loja aparece, e a soma das linhas é a Receita", () => {
    const linhas = linhasPorProfissional([vivo("ana")], [periodo("ana", 7.1), periodo("bia", 1280)]);
    expect(linhas.map((l) => l.id)).toEqual(["ana", "bia"]);
    expect(linhas[1]).toMatchObject({ revenue: 1280, netRevenue: 1280, fila: null });
    expect(linhas.reduce((n, l) => n + Math.round(l.revenue * 100), 0)).toBe(128710);
  });

  it("quem está na loja e não atendeu fica com zero e mantém a fila", () => {
    expect(linhasPorProfissional([vivo("ana")], [])).toEqual([
      {
        id: "ana", name: "ana", specialty: "BARBER", revenue: 0, attendances: 0, netRevenue: null,
        fila: { naFila: 2, esperaMin: 30 },
      },
    ]);
  });

  it("ninguém na loja agora: ainda mostra quem atendeu", () => {
    expect(linhasPorProfissional([], [periodo("bia", 10)])).toHaveLength(1);
    expect(linhasPorProfissional([], [])).toEqual([]);
  });
});

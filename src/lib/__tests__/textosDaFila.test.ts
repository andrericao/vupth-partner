import { textosDaFila } from "../textosDaFila";

describe("textosDaFila", () => {
  it("fila e agenda: Lista de Espera, com a contagem só quando há gente", () => {
    expect(textosDaFila(false, 0)).toEqual({ titulo: "Lista de Espera", vazio: "Nenhum cliente na fila" });
    expect(textosDaFila(false, 2).titulo).toBe("Lista de Espera (2)");
  });

  it("só agenda: fala dos agendados de hoje, e não de fila", () => {
    expect(textosDaFila(true, 0)).toEqual({ titulo: "Agendados de hoje", vazio: "Ninguém agendado" });
    expect(textosDaFila(true, 3).titulo).toBe("Agendados de hoje (3)");
  });
});

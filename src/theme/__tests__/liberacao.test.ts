import { ESCURO_LIBERADO } from "../liberacao";

describe("liberacao do escuro", () => {
  it("o escuro esta oculto (DEC-229): a escolha de tema nao aparece e o app fica no claro", () => {
    expect(ESCURO_LIBERADO).toBe(false);
  });
});

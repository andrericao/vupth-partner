import fs from "fs";
import path from "path";

// sem-telefone-do-profissional (DEC-395, 17/12): o telefone do profissional nao e exibido ao
// cliente. O campo "Telefone de contato" saiu dos Dados da conta e o app nao envia mais o numero.
const RAIZ = path.resolve(__dirname, "../../..");
const ler = (arq: string) => fs.readFileSync(path.join(RAIZ, arq), "utf8");

describe("sem telefone do profissional (DEC-395)", () => {
  it("Dados da conta nao tem o campo Telefone de contato", () => {
    const tela = ler("app/(professional)/settings-account.tsx");
    expect(tela).not.toMatch(/Telefone de contato/);
    expect(tela).not.toContain("telefone-de-contato");
    expect(tela).not.toContain("setContactPhone");
  });

  it("o app nao envia nem guarda o contact_phone", () => {
    expect(ler("src/store/professional.store.ts")).not.toMatch(/contact_?phone/i);
  });
});

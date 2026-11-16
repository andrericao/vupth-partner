import { readFileSync } from "fs";
import { join } from "path";

// termos-duplicado-na-entrada (PAR, André 15/11, print da 7248eac): na tela "Como você vai usar o
// Vupth?" os Termos e a Privacidade apareciam duas vezes (botão-link e linha do rodapé). Fica só a
// linha do rodapé (LinksLegais), em todas as telas de entrada.
const raiz = join(__dirname, "..", "..", "..");
const ler = (p: string) => readFileSync(join(raiz, p), "utf8");

describe("termos-duplicado-na-entrada", () => {
  it("a entrada tem só a linha do rodapé, sem o botão Termos e Privacidade", () => {
    const entrada = ler("app/(auth)/index.tsx");
    expect(entrada).toContain("<LinksLegais />");
    expect(entrada).not.toContain("BotaoTermos");
    expect(ler("src/components/LinksLegais.tsx")).not.toContain("botao-termos");
  });

  it("a bateria abre os termos pelo link do rodapé", () => {
    const bateria = ler(".maestro/bateria_completa.yaml");
    expect(bateria).not.toContain("botao-termos");
    expect(bateria).toContain('id: "link-termos"');
  });
});

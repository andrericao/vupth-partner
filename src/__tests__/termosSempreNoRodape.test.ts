import { readFileSync } from "fs";
import { join } from "path";

// termos-sempre-no-rodape (PAR-13, Andre 14/11): "Termos de uso · Politica de
// privacidade" e o ULTIMO elemento da tela, em todas as telas que o mostram (abaixo
// de Sair da conta e do commit). O que vem depois do </ScrollView> (pilula, modais)
// flutua por cima e nao conta.
const TELAS = [
  "app/(auth)/index.tsx",
  "app/(auth)/login.tsx",
  "app/(auth)/register.tsx",
  "app/(professional)/settings.tsx",
  "app/(owner)/(tabs)/menu.tsx",
];

function depoisDosLinks(arquivo: string): string {
  const fonte = readFileSync(join(__dirname, "..", "..", arquivo), "utf8");
  const inicio = fonte.indexOf("<LinksLegais");
  expect(inicio).toBeGreaterThan(-1);
  const resto = fonte.slice(fonte.indexOf("/>", inicio) + 2);
  const fim = resto.indexOf("</ScrollView>");
  return fim === -1 ? resto : resto.slice(0, fim);
}

describe.each(TELAS)("termos no rodape: %s", (arquivo) => {
  it("nenhum elemento vem depois dos links legais", () => {
    expect(depoisDosLinks(arquivo)).not.toMatch(/<[A-Za-z]/);
  });

  it("o commit, quando a tela o mostra, fica acima dos links", () => {
    const fonte = readFileSync(join(__dirname, "..", "..", arquivo), "utf8");
    const commit = fonte.indexOf("<CommitDoCodigo");
    if (commit !== -1) expect(commit).toBeLessThan(fonte.indexOf("<LinksLegais"));
  });
});

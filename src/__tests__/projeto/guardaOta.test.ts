import fs from "fs";
import path from "path";

// guarda-nao-avisou-preview (25/11): antes de cada OTA o CI confere se ha build com o mesmo
// runtime no canal; sem nenhum, avisa "falta build novo" em vez de ficar verde calado.
const raiz = path.resolve(__dirname, "../../..");
const ci = fs.readFileSync(path.join(raiz, ".github/workflows/ci.yml"), "utf8");
const guarda = fs.readFileSync(path.join(raiz, "tools/guarda-ota.sh"), "utf8");

describe("guarda do OTA no CI", () => {
  it("roda antes de cada publish, no canal certo", () => {
    const g1 = ci.indexOf("run: bash tools/guarda-ota.sh preview");
    const p1 = ci.indexOf("eas update --branch preview");
    const g2 = ci.indexOf("run: bash tools/guarda-ota.sh production");
    const p2 = ci.indexOf("eas update --branch production");
    expect(g1).toBeGreaterThan(-1);
    expect(g2).toBeGreaterThan(-1);
    expect(g1).toBeLessThan(p1);
    expect(g2).toBeLessThan(p2);
  });

  it("a guarda da dev calcula o runtime com a variante preview (senao o hash nao casa com o build)", () => {
    const passo = ci.slice(ci.indexOf("name: Guarda do OTA (dev -> preview)"), ci.indexOf("run: bash tools/guarda-ota.sh preview"));
    expect(passo).toContain("APP_VARIANT: preview");
  });

  it("procura build TERMINADO do canal com o runtime do Android", () => {
    expect(guarda).toContain("runtimeversion:resolve --platform android");
    expect(guarda).toMatch(/eas build:list --platform android --channel "\$canal" --runtime-version "\$runtime"/);
    expect(guarda).toContain("--status finished");
  });

  it("sem build avisa 'falta build novo' e nunca reprova o CI", () => {
    expect(guarda).toContain("::warning title=Falta build novo");
    expect(guarda).toContain("GITHUB_STEP_SUMMARY");
    expect(guarda).not.toMatch(/exit [1-9]/);
  });
});

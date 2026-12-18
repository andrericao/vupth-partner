import fs from "fs";
import path from "path";

// maestro-saldo-com-valores: o repositorio e publico. A senha da conta de teste so entra pelo
// ambiente, e a etapa 19 so roda com os logs fora do git (o Maestro grava o que digita).
const ler = (p: string) => fs.readFileSync(path.resolve(__dirname, "../../..", p), "utf8");

describe("etapa 19 do Maestro", () => {
  it("a senha vem de fora, nunca escrita no fluxo", () => {
    const avulsa = ler(".maestro/avulsas/19.yaml");
    expect(avulsa.match(/^\s*SENHA\w*:.*$/gm)).toEqual(["      SENHA: ${SENHA_SALDO}"]);
  });

  it("o setup.sh pula a etapa sem a senha ou com os logs versionados", () => {
    const setup = ler(".maestro/setup.sh");
    const bloco = setup.slice(setup.indexOf('if [ "$NN" = "19" ]'), setup.indexOf('EXTRAS=(-e "SENHA_SALDO='));
    expect(bloco).toContain('[ -z "${VUPTH_SENHA_SALDO:-}" ]');
    expect(bloco).toContain("check-ignore -q --no-index .maestro/logs/x.txt");
    expect(bloco.match(/continue/g)).toHaveLength(2);
  });
});

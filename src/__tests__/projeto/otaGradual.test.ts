import fs from "fs";
import path from "path";

// ota-producao-direto-100 (DEC-243, 25/11; revoga a escadinha da DEC-174): o OTA da producao
// sai a 100% de uma vez, e o OTA ruim volta com eas update:republish do ultimo grupo bom.
const raiz = path.resolve(__dirname, "../../..");
const ci = fs.readFileSync(path.join(raiz, ".github/workflows/ci.yml"), "utf8");
const voltar = fs.readFileSync(path.join(raiz, ".github/workflows/auto-rollback.yml"), "utf8");

describe("OTA da producao direto a 100%", () => {
  it("main -> production sai sem --rollout-percentage", () => {
    const linha = ci.split("\n").find((l) => l.includes("eas update --branch production"));
    expect(linha).toBeDefined();
    expect(linha).not.toContain("--rollout-percentage");
  });

  it("dev -> preview continua a 100% (sem rollout)", () => {
    const linha = ci.split("\n").find((l) => l.includes("eas update --branch preview"));
    expect(linha).not.toContain("--rollout-percentage");
  });

  it("sem o que so servia a escadinha: nada de aviso de rollout em andamento nem promocao", () => {
    expect(ci).not.toContain("Cannot start a rollout");
    expect(ci).not.toContain("update:edit");
    expect(ci).not.toContain("revert-update-rollout");
  });

  it("nao usa --force", () => {
    expect(ci).not.toMatch(/eas update[^\n]*--force/);
  });
});

describe("voltar o OTA ruim (auto-rollback.yml)", () => {
  it("so roda a mao, com o grupo bom obrigatorio", () => {
    expect(voltar).toMatch(/on:\s*\n\s*workflow_dispatch:/);
    expect(voltar).not.toMatch(/workflow_run|push:|schedule:/);
    expect(voltar).toMatch(/grupo:\s*\n\s*description:[^\n]*\n\s*required: true/);
  });

  it("republica o grupo bom no branch production, sem git revert", () => {
    expect(voltar).toContain('eas update:republish --group "$GRUPO" --branch production');
    expect(voltar).not.toContain("git revert");
    expect(voltar).not.toContain("git push");
  });

  it("o grupo entra por env var, nunca interpolado no shell", () => {
    expect(voltar).toContain("GRUPO: ${{ inputs.grupo }}");
    expect(voltar).not.toMatch(/run:[^\n]*\$\{\{\s*inputs\./);
  });
});

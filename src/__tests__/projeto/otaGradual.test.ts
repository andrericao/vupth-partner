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

  it("todo OTA sai so para Android (DEC-244): sem o runtime do iOS, que nenhum aparelho usa", () => {
    const linhas = ci.split("\n").filter((l) => /eas update --branch/.test(l));
    expect(linhas).toHaveLength(2);
    for (const l of linhas) expect(l).toContain("--platform android");
    const bateria = fs.readFileSync(path.join(raiz, ".maestro/publicar-ota.sh"), "utf8");
    const chamadas = bateria.split("\n").filter((l) => /update --branch/.test(l));
    expect(chamadas.length).toBeGreaterThan(0);
    for (const l of chamadas) expect(l).toContain("--platform android");
  });

  it("nao usa --force", () => {
    expect(ci).not.toMatch(/eas update[^\n]*--force/);
  });
});

describe("os workflows sao YAML valido", () => {
  // 25/11: um "): " solto numa linha `run:` invalidou o auto-rollback.yml, que passou a
  // falhar a cada push ("workflow file issue"). Todo arquivo de .github/workflows tem de ler.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const YAML = require("js-yaml") as { load: (s: string) => unknown };
  const pasta = path.join(raiz, ".github/workflows");
  it.each(fs.readdirSync(pasta).filter((f) => /\.ya?ml$/.test(f)))("%s le como YAML, com on e jobs", (arq) => {
    const doc = YAML.load(fs.readFileSync(path.join(pasta, arq), "utf8")) as Record<string, unknown>;
    expect(doc.on ?? doc[true as unknown as string]).toBeDefined();
    expect(doc.jobs).toBeDefined();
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

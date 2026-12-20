import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";

// maestro-no-app-de-teste (DEC-424): o Maestro da branch roda no "VUPTH teste", nunca no preview.
const RAIZ = path.resolve(__dirname, "../../..");
const setup = fs.readFileSync(path.join(RAIZ, ".maestro/setup.sh"), "utf8");

describe("setup.sh --teste", () => {
  it.each([[[]], [["xyz"]], [["--etapas"]]])("sem um commit valido (%j), para antes de tocar no celular", (args) => {
    const r = spawnSync("bash", [".maestro/setup.sh", "--teste", ...args], {
      cwd: RAIZ,
      encoding: "utf8",
      env: { ...process.env, VUPTH_TRAVA: "1" },
    });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("--teste pede o commit");
  });

  it("o pacote do preview so aparece no valor padrao: todo o resto segue o app escolhido", () => {
    const linhas = setup.split("\n").filter((l) => !l.trimStart().startsWith("#") && /partner\\?\.preview/.test(l));
    expect(linhas).toHaveLength(2); // o padrao e a troca nos fluxos
    expect(setup).toContain('-e "APP_ID=$APP"');
  });

  it("o verde da branch nao marca a etapa como aprovada na bateria da dev", () => {
    expect(setup).toContain('[ -z "$COMMIT_TESTE" ] || APROVADOS=$(mktemp)');
  });
});

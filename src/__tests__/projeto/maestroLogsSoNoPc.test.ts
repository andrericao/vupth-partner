import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";

// logs-so-no-pc (17/12): os prints e registros da bateria mostram o celular do Andre, e o
// repositorio e publico. Nada de .maestro/logs/ vai ao GitHub, nem pelo setup.sh.
const RAIZ = path.resolve(__dirname, "../../..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: RAIZ, encoding: "utf8" });

describe("logs da bateria ficam so no PC", () => {
  it.each(["relatorio.txt", "crash.txt", "FALHA_x.png", "etapa/maestro.log", "para-o-andre/para-o-andre_x.png"])(
    "%s e ignorado pelo git",
    (arquivo) => {
      expect(() => git("check-ignore", "-q", "--no-index", `.maestro/logs/2026-01-01_000000/${arquivo}`)).not.toThrow();
    }
  );

  it("nenhum log esta versionado", () => {
    expect(git("ls-files", ".maestro/logs", "logs").trim()).toBe("");
  });

  it("o setup.sh nao commita nem da push", () => {
    expect(fs.readFileSync(path.join(RAIZ, ".maestro/setup.sh"), "utf8")).not.toMatch(/\bgit (-C \S+ )?(add|commit|push)\b/);
  });
});

import fs from "fs";
import path from "path";

// teste-igual-ao-github (DEC-286): o PC (pre-push) e o GitHub (ci.yml) rodam o MESMO
// arquivo, com os mesmos passos, TZ=UTC e sem o .env do PC.
const raiz = path.resolve(__dirname, "../../..");
const ler = (f: string) => fs.readFileSync(path.join(raiz, f), "utf8");
const script = ler("tools/testes-ci.sh");
const ci = ler(".github/workflows/ci.yml");
const prePush = ler(".githooks/pre-push");

describe("tools/testes-ci.sh", () => {
  it("os quatro passos, na ordem, uniao do CI e do pre-push", () => {
    const passos = [
      "npx eslint . --max-warnings 0",
      "npx tsc --noEmit",
      "npx jest --ci --coverage --bail --passWithNoTests --cacheDirectory /tmp/jest-cache",
      "npx expo-doctor",
    ];
    const pos = passos.map((p) => script.indexOf(p));
    expect(pos.every((p) => p > -1)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(script).toContain("set -euo pipefail");
  });

  it("TZ=UTC e sem o .env do PC", () => {
    expect(script).toContain("export TZ=UTC");
    expect(script).toContain("export EXPO_NO_DOTENV=1");
    expect(script).toContain("unset EXPO_PUBLIC_API_ENV EXPO_PUBLIC_API_LOCAL_IP");
  });

  it("o CI e o pre-push chamam o script; nenhum deles roda os passos por fora", () => {
    expect(ci).toContain("run: bash tools/testes-ci.sh");
    expect(prePush).toContain("bash tools/testes-ci.sh");
    for (const arquivo of [ci, prePush]) {
      expect(arquivo).not.toMatch(/^\s*(run: )?npx (eslint|tsc|expo-doctor)/m);
      expect(arquivo).not.toMatch(/^\s*(run: )?npm (test|run --silent (lint|typecheck))/m);
    }
  });

  it("o pre-push segue com a trava (flock) e o log da falha", () => {
    expect(prePush).toContain('TRAVA="flock /tmp/vupth-maestro.lock"');
    expect(prePush).toContain("_testes_FALHA.txt");
  });

  it("os testes nao leem o .env (so o app em desenvolvimento le)", () => {
    const pastas = ["src", "app"];
    const proibido = /require\(["']dotenv["']\)|from ["']dotenv["']|@expo\/env/;
    const achados: string[] = [];
    const varrer = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) varrer(p);
        else if (/\.(ts|tsx|js)$/.test(e.name) && proibido.test(fs.readFileSync(p, "utf8"))) achados.push(p);
      }
    };
    pastas.forEach((d) => varrer(path.join(raiz, d)));
    expect(achados).toEqual([]);
  });
});

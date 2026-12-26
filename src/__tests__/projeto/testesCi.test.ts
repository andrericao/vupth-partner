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
      'npx jest --ci --coverage --bail --passWithNoTests --cacheDirectory "${TMPDIR:-/tmp}/jest-cache"',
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

  it("sem o GIT_DIR do pre-push, antes de qualquer teste", () => {
    const limpa = script.indexOf("unset $(git rev-parse --local-env-vars)");
    expect(limpa).toBeGreaterThan(-1);
    expect(limpa).toBeLessThan(script.indexOf("npx eslint"));
  });

  it("o CI e o pre-push chamam o script; nenhum deles roda os passos por fora", () => {
    expect(ci).toContain("run: bash tools/testes-ci.sh $AFETADOS");
    expect(prePush).toContain("bash tools/testes-ci.sh --afetados origin/dev");
    for (const arquivo of [ci, prePush]) {
      expect(arquivo).not.toMatch(/^\s*(run: )?npx (eslint|tsc|expo-doctor)/m);
      expect(arquivo).not.toMatch(/^\s*(run: )?npm (test|run --silent (lint|typecheck))/m);
    }
  });

  it("o pre-push segue com a trava (flock) e o log da falha", () => {
    expect(prePush).toContain('TRAVA="sh tools/com-trava-do-pc.sh"');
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

// testes-da-noite (DEC-293, 02/12): completo a noite e no dev -> main; so o afetado no PR.
const noite = ler(".github/workflows/noite.yml");

describe("testes-da-noite", () => {
  it("o modo afetados: jest --changedSince sem o piso; lint e typecheck completos", () => {
    expect(script).toContain('npx jest --ci --bail --passWithNoTests --cacheDirectory "${TMPDIR:-/tmp}/jest-cache" --changedSince "$BASE"');
    const afetados = script.slice(script.indexOf("else\n  passo \"3/4  testes afetados"));
    expect(afetados).toContain("--changedSince");
    expect(afetados).not.toContain("--coverage");
    expect(script.indexOf("npx eslint . --max-warnings 0")).toBeLessThan(script.indexOf('if [[ -z "$BASE" ]]'));
    expect(script.indexOf("npx tsc --noEmit")).toBeLessThan(script.indexOf('if [[ -z "$BASE" ]]'));
  });

  // Noite vermelha de 26/12: o #269 mudou a Fila e passou, porque o teste que le a Fila nao rodou no PR.
  it("o modo afetados roda sempre os testes que leem o codigo como texto, sem parar no primeiro erro", () => {
    expect(script).toContain("grep -rlE 'readFileSync|readdirSync' src app --include='*.test.ts' --include='*.test.tsx'");
    expect(script).toContain('npx jest --ci --cacheDirectory "${TMPDIR:-/tmp}/jest-cache" --runTestsByPath $LEITORES');
    expect(script.indexOf("--runTestsByPath")).toBeGreaterThan(script.indexOf('--changedSince "$BASE"\n'));
  });

  it("base que nao existe cai no completo (nunca testa menos sem saber)", () => {
    expect(script).toContain("roda o completo");
  });

  it("o PR para a dev roda o afetado; o resto (dev -> main, push da main) o completo", () => {
    expect(ci).toContain("github.event_name == 'pull_request' && github.base_ref == 'dev' && '--afetados origin/dev' || ''");
    expect(ci).toContain("fetch-depth: 0");
    expect(ci).not.toContain("github.head_ref != 'dev'");
  });

  it("a noite roda o completo na dev, as 03h de Brasilia", () => {
    expect(noite).toContain('cron: "0 6 * * *"');
    expect(noite).toContain("ref: dev");
    expect(noite).toContain("bash tools/testes-ci.sh 2>&1");
    expect(noite).not.toContain("--afetados");
    expect(noite).toContain("workflow_dispatch");
  });
});

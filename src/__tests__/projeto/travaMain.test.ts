import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";

// bloquear-push-na-main (DEC-284): o pre-push recusa destino refs/heads/main
// antes dos testes; branch e dev seguem.
const raiz = path.resolve(__dirname, "../../..");
const trava = path.join(raiz, ".githooks/trava-main.sh");
const rodar = (entrada: string) => spawnSync("sh", [trava], { input: entrada, encoding: "utf8" });
const Z = "0".repeat(40);
const A = "a".repeat(40);

describe("trava da main no pre-push", () => {
  it("recusa push para a main, com a mensagem", () => {
    const r = rodar(`refs/heads/dev ${A} refs/heads/main ${Z}\n`);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("a main só recebe por PR do André");
  });

  it("recusa mesmo quando a main vem junto de outra ref", () => {
    const r = rodar(`refs/heads/feat/x ${A} refs/heads/feat/x ${Z}\nrefs/heads/dev ${A} refs/heads/main ${Z}\n`);
    expect(r.status).toBe(1);
  });

  it("deixa passar branch de item, dev e entrada vazia", () => {
    expect(rodar(`refs/heads/feat/x ${A} refs/heads/feat/x ${Z}\n`).status).toBe(0);
    expect(rodar(`refs/heads/dev ${A} refs/heads/dev ${Z}\n`).status).toBe(0);
    expect(rodar("").status).toBe(0);
  });

  it("nao confunde main com nomes parecidos", () => {
    expect(rodar(`refs/heads/x ${A} refs/heads/main-velha ${Z}\n`).status).toBe(0);
    expect(rodar(`refs/heads/x ${A} refs/heads/feat/main ${Z}\n`).status).toBe(0);
  });

  it("o pre-push chama a trava antes de qualquer teste, e ela e executavel", () => {
    const prePush = fs.readFileSync(path.join(raiz, ".githooks/pre-push"), "utf8");
    const chamada = prePush.indexOf('"$(dirname "$0")/trava-main.sh"');
    expect(chamada).toBeGreaterThan(-1);
    expect(chamada).toBeLessThan(prePush.indexOf("bash tools/testes-ci.sh"));
    expect(chamada).toBeLessThan(prePush.indexOf("node-certo.sh"));
    expect(fs.statSync(trava).mode & 0o111).not.toBe(0);
    expect(prePush).not.toMatch(/Bypass de emergencia/);
  });
});

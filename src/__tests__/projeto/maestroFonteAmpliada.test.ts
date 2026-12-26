import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

// testar-com-fonte-ampliada (DEC-568): a bateria mexe na fonte do celular e tem de devolver.
const raiz = path.resolve(__dirname, "../../..");
const script = path.join(raiz, ".maestro/fonte.sh");

let pasta: string;
const arq = (nome: string) => path.join(pasta, nome);
const fonte = () => fs.readFileSync(arq("fonte"), "utf8").trim();

function rodar(...args: string[]) {
  return spawnSync("bash", [script, ...args], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${pasta}:${process.env.PATH}`, VUPTH_FONTE_ANTES: arq("antes"), CELULAR: arq("fonte"), ANDROID_SERIAL: "abc" },
  });
}

beforeEach(() => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), "fonte-"));
  // adb de mentira: guarda a fonte num arquivo; com o arquivo "sem-cabo", nao responde.
  fs.writeFileSync(
    arq("adb"),
    `#!/bin/bash
[ -f "$CELULAR.sem-cabo" ] && exit 1
case "$3" in
  get) cat "$CELULAR" ;;
  put) echo "$6" > "$CELULAR" ;;
  delete) echo null > "$CELULAR" ;;
esac
`,
    { mode: 0o755 }
  );
  fs.writeFileSync(arq("fonte"), "0.85\n");
});
afterEach(() => fs.rmSync(pasta, { recursive: true }));

describe("fonte ampliada na bateria do Maestro", () => {
  it("aumenta e devolve o tamanho de antes", () => {
    expect(rodar("aumentar", "1.3").status).toBe(0);
    expect(fonte()).toBe("1.3");
    expect(rodar("devolver").status).toBe(0);
    expect(fonte()).toBe("0.85");
    expect(fs.existsSync(arq("antes-abc"))).toBe(false);
  });

  it("aumentar de novo nao perde o tamanho de antes", () => {
    rodar("aumentar", "1.0");
    rodar("aumentar", "1.3");
    rodar("devolver");
    expect(fonte()).toBe("0.85");
  });

  it("celular que nunca mudou a fonte volta a nao ter valor", () => {
    fs.writeFileSync(arq("fonte"), "null\n");
    rodar("aumentar", "1.3");
    rodar("devolver");
    expect(fonte()).toBe("null");
  });

  it("sem o cabo na hora de devolver, avisa e guarda para a proxima", () => {
    rodar("aumentar", "1.3");
    fs.writeFileSync(arq("fonte.sem-cabo"), "");
    const r = rodar("devolver");
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("NAO voltou");
    fs.rmSync(arq("fonte.sem-cabo"));
    rodar("devolver");
    expect(fonte()).toBe("0.85");
  });

  it("devolve a fonte que o Client deixou guardada", () => {
    fs.writeFileSync(arq("fonte"), "1.3\n");
    fs.writeFileSync(arq("antes-unico"), "0.85\n");
    rodar("aumentar", "1.5");
    rodar("devolver");
    expect(fonte()).toBe("0.85");
    expect(fs.existsSync(arq("antes-unico"))).toBe(false);
  });

  it("sem nada guardado, ou com tamanho invalido, nao mexe no celular", () => {
    expect(rodar("devolver").status).toBe(0);
    expect(rodar("aumentar", "9").status).toBe(1);
    expect(fonte()).toBe("0.85");
  });

  it("o setup.sh devolve na saida, tambem quando falha, e antes de comecar", () => {
    const setup = fs.readFileSync(path.join(raiz, ".maestro/setup.sh"), "utf8");
    const armar = setup.indexOf(`trap 'bash "$(dirname "$0")/fonte.sh" devolver' EXIT`);
    expect(armar).toBeGreaterThan(-1);
    expect(armar).toBeLessThan(setup.indexOf('fonte.sh" aumentar'));
    expect(setup.match(/^\s*trap .* EXIT/gm)).toHaveLength(1);
    expect(setup).toContain('aprovar() { [ -z "$FONTE" ] || return 0;');
  });
});

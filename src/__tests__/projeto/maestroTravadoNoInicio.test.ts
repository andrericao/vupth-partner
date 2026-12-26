import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

// maestro-travado-no-inicio (26/12): o Maestro ficou mudo ate o limite de 40 min sem dar um passo.
const setup = fs.readFileSync(path.resolve(__dirname, "../../../.maestro/setup.sh"), "utf8");
const funcoes = setup.slice(setup.indexOf("vigiar_inicio() {"), setup.indexOf("# 6b. emulador-lento"));

// Um "maestro" falso: mudo (so dorme) ou bom (escreve o primeiro passo e termina).
const FALSO = `
import os, sys, time
pasta = sys.argv[sys.argv.index("--debug-output") + 1]
os.makedirs(pasta, exist_ok=True)
vezes = os.path.join(os.path.dirname(pasta), "vezes")
n = len(open(vezes).read()) if os.path.exists(vezes) else 0
open(vezes, "a").write("x")
modo = os.environ["MODO"]
if modo == "mudo" or (modo == "mudo-uma-vez" and n == 0):
    time.sleep(60)
open(os.path.join(pasta, "maestro.log"), "w").write("Define variables COMPLETED\\n")
if modo == "demorado":
    time.sleep(4)
print("05.01 · passo... COMPLETED")
`;

function rodar(modo: string) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "travado-"));
  const falso = path.join(pasta, "falso.py");
  fs.writeFileSync(falso, FALSO);
  const script = `
RODADA="${pasta}"; RELATORIO="$RODADA/relatorio.txt"; SERIAL=x; SUPERVISAO=0; TAG=t; ETAPA_MAX=50; INICIO_MAX=2
CMD=(python3 "${falso}"); EXTRAS=(); REPETINDO=""
celular_ok() { :; }; papel_do_andre() { :; }; foto_na_frente() { :; }; adb() { :; }
juntar_para_o_andre() { :; }; onde_parou() { :; }; print_da_falha() { :; }
# O teste roda no PC da bateria: nunca encerra um Maestro de verdade.
pkill() { case "$*" in *AppKt*) return 0 ;; esac; command pkill "$@"; }
verde_ou_pulada() { echo "✅ $1" >> "$RELATORIO"; }
${funcoes}
rodar etapa_05a fluxo.yaml`;
  const inicio = Date.now();
  const r = spawnSync("bash", ["-c", script], { encoding: "utf8", env: { ...process.env, MODO: modo }, timeout: 45000 });
  const texto = fs.readFileSync(path.join(pasta, "relatorio.txt"), "utf8");
  const vezes = fs.readFileSync(path.join(pasta, "vezes"), "utf8").length;
  fs.rmSync(pasta, { recursive: true });
  return { rc: r.status, texto, vezes, segundos: (Date.now() - inicio) / 1000 };
}

describe("Maestro travado antes do primeiro passo", () => {
  it("mudo uma vez: encerra, repete e passa", () => {
    const r = rodar("mudo-uma-vez");
    expect(r).toMatchObject({ rc: 0, vezes: 2 });
    expect(r.texto).toContain("repetindo a etapa uma vez");
    expect(r.texto).toContain("✅ etapa_05a");
  }, 60000);

  it("mudo duas vezes: reprova e diz que nao e o app, sem uma terceira vez", () => {
    const r = rodar("mudo");
    expect(r).toMatchObject({ rc: 1, vezes: 2 });
    expect(r.texto).toContain("nao e o app");
    expect(r.texto).not.toContain("✅");
  }, 60000);

  it("etapa que comecou e passa do tempo do inicio nao e encerrada", () => {
    const r = rodar("demorado");
    expect(r).toMatchObject({ rc: 0, vezes: 1 });
    expect(r.texto).toBe("✅ etapa_05a\n");
  }, 60000);
});

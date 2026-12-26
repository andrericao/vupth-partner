import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

// etapa-pulada-nao-e-verde (25/12): o Maestro termina com 0 quando um "when:" pula o bloco.
const raiz = path.resolve(__dirname, "../../..");
const ler = (p: string) => fs.readFileSync(path.join(raiz, p), "utf8");
const setup = ler(".maestro/setup.sh");
const funcoes = setup.slice(setup.indexOf("pulados() {"), setup.indexOf("# maestro-emergencia: a 00 reprovou"));

function julgar(saida: string) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "pulada-"));
  const log = path.join(pasta, "etapa.txt");
  fs.writeFileSync(log, saida);
  const r = spawnSync("bash", ["-c", `${funcoes}\nverde_ou_pulada etapa_22 "$1"`, "teste", log], { encoding: "utf8" });
  fs.rmSync(pasta, { recursive: true });
  return { rc: r.status, texto: r.stdout };
}

describe("etapa pulada na bateria do Maestro", () => {
  it("tudo rodou: verde, sem mais nada", () => {
    expect(julgar("22.03 · o agendado entra na fila... COMPLETED\n")).toEqual({ rc: 0, texto: "✅ etapa_22\n" });
  });

  it("a prova pulou: sai como pulada e com codigo proprio", () => {
    const { rc, texto } = julgar("22.04 · codigo desligado: inicia antes da hora (prova)... SKIPPED\n");
    expect(rc).toBe(3);
    expect(texto).not.toContain("✅");
    expect(texto).toContain("⏭  pulou: 22.04 · codigo desligado");
  });

  it("um bloco comum pulou: segue verde, mas o relatorio diz qual", () => {
    const { rc, texto } = julgar("  06.45 · bonificacao · so com campanha... SKIPPED\nRun flow when id: x is visible... SKIPPED\n");
    expect(rc).toBe(0);
    expect(texto).toBe("✅ etapa_22\n   ⏭  pulou: 06.45 · bonificacao · so com campanha\n");
  });

  it("pulada nao entra nas aprovadas nem reprova a bateria", () => {
    expect(setup).toContain('case $? in 0) aprovar "$NN" ;; 3) ;; *) RESULTADO=1 ;; esac');
  });

  it("a 22 marca a sua prova", () => {
    expect(ler(".maestro/etapas/22_iniciar_antes_da_hora.yaml")).toContain("(prova)");
  });
});

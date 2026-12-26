import { execSync, spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

// script-app-de-teste (DEC-285): as recusas e os dois caminhos (instala ou mostra o link),
// num repositorio de mentira, com EAS e adb de mentira (nada vai ao Expo).
const SCRIPT = path.resolve(__dirname, "../../../tools/app-de-teste.sh");

// Sem GIT_DIR e afins (o pre-push os exporta): o git daqui so pode mexer no repositorio de mentira.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_"))) as NodeJS.ProcessEnv;

type Cena = { raiz: string; eas: string; adb: string; marcas: string; apk: string };

function montar(aparelhos = 1): Cena {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "app-de-teste-"));
  const sh = (c: string, cwd = base) => execSync(c, { cwd, env, stdio: "pipe" });
  sh("git init -q --bare -b dev origem.git");
  sh("git clone -q origem.git repo");
  const raiz = path.join(base, "repo");
  sh("git switch -q -c dev && git -c user.email=t@t -c user.name=t commit -q --allow-empty -m inicio && git push -q origin dev", raiz);
  const marcas = path.join(base, "marcas.txt");
  const apk = path.join(base, "app.apk");
  fs.writeFileSync(apk, "apk");
  const eas = path.join(base, "eas");
  fs.writeFileSync(
    eas,
    `#!/usr/bin/env bash\necho "eas $*" >> ${marcas}\necho '[{"artifacts":{"applicationArchiveUrl":"file://${apk}"}}]'\n`,
  );
  const linhas = Array.from({ length: aparelhos }, (_, i) => `SERIAL${i}\\tdevice`).join("\\n");
  const adb = path.join(base, "adb");
  fs.writeFileSync(
    adb,
    `#!/usr/bin/env bash\nif [ "$1" = devices ]; then printf 'List of devices attached\\n${linhas}\\n'; else echo "adb $*" >> ${marcas}; fi\n`,
  );
  fs.chmodSync(eas, 0o755);
  fs.chmodSync(adb, 0o755);
  return { raiz, eas, adb, marcas, apk };
}

function rodar(c: Cena, args: string[] = [], entrada = "") {
  return spawnSync("bash", [SCRIPT, ...args], {
    input: entrada,
    encoding: "utf8",
    env: { ...env, RAIZ: c.raiz, EAS: c.eas, ADB: c.adb },
  });
}
const marcas = (c: Cena) => (fs.existsSync(c.marcas) ? fs.readFileSync(c.marcas, "utf8") : "");

describe("tools/app-de-teste.sh", () => {
  it("recusa opcao desconhecida", () => {
    const r = rodar(montar(), ["--sem-isso"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("opção desconhecida");
  });

  it("recusa fora da dev", () => {
    const c = montar();
    execSync("git switch -q -c feat/x", { cwd: c.raiz, env });
    const r = rodar(c, ["--simular"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("sai da dev");
  });

  it("recusa com arquivo solto", () => {
    const c = montar();
    fs.writeFileSync(path.join(c.raiz, "solto.txt"), "x");
    const r = rodar(c, ["--simular"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("git status");
  });

  it("recusa a dev diferente da do GitHub", () => {
    const c = montar();
    execSync("git -c user.email=t@t -c user.name=t commit -q --allow-empty -m local", { cwd: c.raiz, env });
    const r = rodar(c, ["--simular"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("git pull");
  });

  it("--simular mostra app, perfil e commit e os passos, sem chamar o EAS", () => {
    const c = montar();
    const r = rodar(c, ["--simular"]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("com.vupth.partner.preview");
    expect(r.stdout).toContain("Perfil: preview");
    expect(r.stdout).toMatch(/Commit: [0-9a-f]{7} inicio/);
    expect(r.stdout).toContain("eas build --profile preview --platform android");
    expect(marcas(c)).toBe("");
  });

  it("--teste --simular: o VUPTH teste, perfil e canal teste (DEC-349)", () => {
    const c = montar();
    const r = rodar(c, ["--teste", "--simular"]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("VUPTH teste (com.vupth.partner.teste)");
    expect(r.stdout).toContain("Perfil: teste (API de staging, canal teste)");
    expect(r.stdout).toContain("eas build --profile teste --platform android");
    expect(marcas(c)).toBe("");
  });

  it("recusa argumentos demais", () => {
    const r = rodar(montar(), ["--teste", "--simular", "--teste"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("argumentos demais");
  });

  it("sem o 'sim', nao gera", () => {
    const c = montar();
    const r = rodar(c, [], "nao\n");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("cancelado");
    expect(marcas(c)).toBe("");
  });

  it("com o 'sim' e um aparelho: gera no EAS e instala pelo adb", () => {
    const c = montar(1);
    const r = rodar(c, [], "sim\n");
    expect(r.status).toBe(0);
    expect(marcas(c)).toContain("eas build --profile preview --platform android --non-interactive --wait --json");
    expect(marcas(c)).toMatch(/adb install -r .+\.apk/);
    expect(r.stdout).toContain("Instalado no aparelho");
  });

  it("ADB com argumentos (flock … adb) tambem instala", () => {
    const c = montar(1);
    const r = spawnSync("bash", [SCRIPT], {
      input: "sim\n",
      encoding: "utf8",
      env: { ...env, RAIZ: c.raiz, EAS: c.eas, ADB: `env ${c.adb}` },
    });
    expect(r.status).toBe(0);
    expect(marcas(c)).toMatch(/adb install -r .+\.apk/);
  });

  it.each([0, 2])("com %i aparelhos: nao instala, mostra o link", (n) => {
    const c = montar(n);
    const r = rodar(c, [], "sim\n");
    expect(r.status).toBe(0);
    expect(marcas(c)).not.toContain("adb install");
    expect(r.stdout).toContain(`file://${c.apk}`);
  });

  it("nao grava login nem token", () => {
    const s = fs.readFileSync(SCRIPT, "utf8");
    expect(s).not.toMatch(/eas login|EXPO_TOKEN=|>\s*~\/\.expo|sntrys_/);
  });
});

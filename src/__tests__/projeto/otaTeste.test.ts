import { execSync, spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

// app-de-teste (DEC-349): o tools/ota-teste.sh publica so a branch de um item no canal teste,
// num repositorio de mentira, com um EAS de mentira (nada vai ao Expo).
const SCRIPT = path.resolve(__dirname, "../../../tools/ota-teste.sh");

// Sem GIT_DIR e afins (o pre-push os exporta): o git daqui so pode mexer no repositorio de mentira.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_"))) as NodeJS.ProcessEnv;

type Cena = { raiz: string; eas: string; marcas: string };

function montar(): Cena {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ota-teste-"));
  const sh = (c: string, cwd = base) => execSync(c, { cwd, env, stdio: "pipe" });
  const git = "git -c user.email=t@t -c user.name=t";
  sh("git init -q --bare -b dev origem.git");
  sh("git clone -q origem.git repo");
  const raiz = path.join(base, "repo");
  sh(`git switch -q -c dev && ${git} commit -q --allow-empty -m inicio && git push -q origin dev`, raiz);
  sh(`git switch -q -c feat/item && ${git} commit -q --allow-empty -m item`, raiz);
  const marcas = path.join(base, "marcas.txt");
  const eas = path.join(base, "eas");
  fs.writeFileSync(eas, `#!/usr/bin/env bash\necho "APP_VARIANT=$APP_VARIANT eas $*" >> ${marcas}\n`);
  fs.chmodSync(eas, 0o755);
  return { raiz, eas, marcas };
}

const rodar = (c: Cena, args: string[] = []) =>
  spawnSync("bash", [SCRIPT, ...args], { encoding: "utf8", env: { ...env, RAIZ: c.raiz, EAS: c.eas } });
const marcas = (c: Cena) => (fs.existsSync(c.marcas) ? fs.readFileSync(c.marcas, "utf8") : "");

describe("tools/ota-teste.sh", () => {
  it("recusa opcao desconhecida", () => {
    const r = rodar(montar(), ["--outra"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("opção desconhecida");
  });

  it("recusa fora de uma branch de item", () => {
    const c = montar();
    execSync("git switch -q dev", { cwd: c.raiz, env });
    const r = rodar(c);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("branch de um item");
  });

  it("recusa com mudanca nao commitada", () => {
    const c = montar();
    fs.writeFileSync(path.join(c.raiz, "solto.txt"), "x");
    const r = rodar(c);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("não commitada");
  });

  it("recusa quando a origin/dev nao esta na branch", () => {
    const c = montar();
    const git = "git -c user.email=t@t -c user.name=t";
    execSync(`git switch -q dev && ${git} commit -q --allow-empty -m nova && git push -q origin dev && git switch -q feat/item`, {
      cwd: c.raiz,
      env,
      stdio: "pipe",
    });
    const r = rodar(c);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("traga a dev");
  });

  it("--simular confere e nao publica", () => {
    const c = montar();
    const r = rodar(c, ["--simular"]);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/Canal: teste · branch feat\/item · [0-9a-f]{7} item/);
    expect(marcas(c)).toBe("");
  });

  it("publica no canal teste com a variante teste", () => {
    const c = montar();
    const r = rodar(c);
    expect(r.status).toBe(0);
    expect(marcas(c)).toMatch(/APP_VARIANT=teste eas update --branch teste --platform android --message [0-9a-f]{7} item/);
    expect(r.stdout).toContain("Publicado");
  });
});

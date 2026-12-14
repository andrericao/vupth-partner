import fs from "fs";
import path from "path";

// sentry-sourcemaps-ota (DEC-277): todo OTA (preview e producao) manda os source
// maps ao Sentry; o token so no ambiente, nunca no repositorio.
const raiz = path.resolve(__dirname, "../../..");
const ler = (f: string) => fs.readFileSync(path.join(raiz, f), "utf8");
const ci = ler(".github/workflows/ci.yml");
const script = ler("tools/sourcemaps-sentry.sh");

describe("source maps do OTA no Sentry", () => {
  it("cada publish do CI e seguido do envio dos mapas, no canal certo", () => {
    for (const [canal, ref] of [
      ["preview", "refs/heads/dev"],
      ["production", "refs/heads/main"],
    ]) {
      const pub = ci.indexOf(`eas update --branch ${canal}`);
      const envio = ci.indexOf("run: bash tools/sourcemaps-sentry.sh", pub);
      expect(pub).toBeGreaterThan(-1);
      expect(envio).toBeGreaterThan(pub);
      const passo = ci.slice(ci.lastIndexOf("- name: Source maps ao Sentry", envio), envio);
      expect(passo).toContain(`if: github.ref == '${ref}'`);
      expect(passo).toContain("SENTRY_AUTH_TOKEN: ${{ secrets.SENTRY_AUTH_TOKEN }}");
    }
  });

  it("o publish manual da bateria tambem manda os mapas", () => {
    const pub = ler(".maestro/publicar-ota.sh");
    expect(pub.indexOf("bash tools/sourcemaps-sentry.sh")).toBeGreaterThan(pub.indexOf('"$EAS" update'));
  });

  it("usa o envio do Sentry para Expo sobre a pasta dist; sem token avisa e nao derruba o OTA", () => {
    expect(script).toContain("npx sentry-expo-upload-sourcemaps dist");
    expect(script).toMatch(/if \[ -z "\$\{SENTRY_AUTH_TOKEN:-\}" \]; then\n\s+echo "::warning::[^\n]+"\n\s+exit 0/);
  });

  it("nenhum token do Sentry no repositorio", () => {
    for (const f of [".github/workflows/ci.yml", "tools/sourcemaps-sentry.sh", "app.json", "eas.json", ".maestro/publicar-ota.sh"]) {
      expect(ler(f)).not.toMatch(/sntrys_[A-Za-z0-9]/);
    }
  });

  it("o Metro do Sentry grava o Debug ID e o release segue = commit", () => {
    expect(ler("metro.config.js")).toContain("getSentryExpoConfig");
    expect(ler("src/lib/sentry.ts")).toContain("release: commit ?? undefined");
  });
});

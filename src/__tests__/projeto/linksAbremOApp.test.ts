// links-abrem-o-app (DEC-270): https://parceiro.vupth.com abre o app de producao (App Link verificado),
// como o Client faz em app.vupth.com (DEC-161). So em production/prod-apk (DEC-180), so os caminhos que
// o app abre (nunca /apresentacao, /baixar nem vupth.com, DEC-257) e o assetlinks.json gerado no build
// do Pages a partir da variavel ASSETLINKS_SHA256.
import fs from "fs";
import os from "os";
import path from "path";

const raiz = path.resolve(__dirname, "../../..");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const appConfig = require(path.join(raiz, "app.config.js")) as ((a: { config: any }) => any) & {
  APP_LINK: { action: string; autoVerify: boolean; data: Record<string, string>[]; category: string[] };
  APP_LINK_LIGADO: boolean;
  CAMINHOS_DO_APP: string[];
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const gerador = require(path.join(raiz, "tools/gerar-assetlinks.js")) as {
  digitais: (v?: string) => string[];
  assetlinks: (l: string[]) => unknown;
  gerar: (saida: string, valor?: string) => string | null;
  PACOTE: string;
};

// Os dois da Play Console do com.vupth.partner (orquestrador, 30/11): nao sao segredo.
const ASSINATURA_DA_PLAY = "F6:54:3E:EA:D3:D7:D5:E8:E5:B5:A1:E7:98:8D:6F:C5:CA:5F:2A:08:61:F4:A7:A9:F5:C2:01:7D:8E:9D:DB:AA";
const UPLOAD = "E6:56:B3:C7:7A:6A:1A:DB:66:DF:DD:B1:02:04:B1:ED:A2:44:76:4C:C1:93:FA:CA:C9:CA:69:75:3D:67:D3:AA";

const base = () => ({
  name: "Vupth Parceiros",
  android: { package: "com.vupth.partner" },
  ios: { bundleIdentifier: "com.vupth.partner" },
});

describe("app.config.js: App Link de parceiro.vupth.com", () => {
  const guardado = { ...process.env };
  afterEach(() => {
    process.env = { ...guardado };
  });
  const rodar = (env: Record<string, string | undefined>) => {
    delete process.env.APP_VARIANT;
    delete process.env.EAS_BUILD_PROFILE;
    Object.assign(process.env, env);
    return appConfig({ config: base() });
  };
  const appLinks = (c: any) => (c.android.intentFilters ?? []).filter((f: any) => f.autoVerify);

  // reverter-filtro-de-links (DEC-295): desligado ate o AAB novo; a producao segue no runtime b987de64.
  it("DEC-295: desligado, a producao nao ganha intent filter (o runtime do teste fechado nao muda)", () => {
    expect(appConfig.APP_LINK_LIGADO).toBe(false);
    for (const env of [{}, { EAS_BUILD_PROFILE: "production" }, { EAS_BUILD_PROFILE: "prod-apk" }]) {
      expect(rodar(env).android.intentFilters).toBeUndefined();
    }
  });

  (appConfig.APP_LINK_LIGADO ? it : it.skip)("production e prod-apk tem o App Link verificado (https, BROWSABLE e DEFAULT)", () => {
    for (const perfil of ["production", "prod-apk"]) {
      const [f, ...resto] = appLinks(rodar({ EAS_BUILD_PROFILE: perfil }));
      expect(resto).toEqual([]);
      expect(f).toMatchObject({ action: "VIEW", autoVerify: true, category: ["BROWSABLE", "DEFAULT"] });
      expect(f.data[0]).toEqual({ scheme: "https", host: "parceiro.vupth.com" });
    }
  });

  it("o OTA da main no CI (sem perfil nem variante) da o mesmo config do build de producao (fingerprint igual)", () => {
    const ci = rodar({});
    const build = rodar({ EAS_BUILD_PROFILE: "production" });
    expect(ci.android.intentFilters).toEqual(build.android.intentFilters);
  });

  it("preview e development nao tem App Link (DEC-180), nem pelo APP_VARIANT nem pelo perfil", () => {
    for (const env of [{ APP_VARIANT: "preview" }, { EAS_BUILD_PROFILE: "preview", APP_VARIANT: "preview" }, { APP_VARIANT: "development" }, { EAS_BUILD_PROFILE: "development" }]) {
      expect(rodar(env).android.intentFilters).toBeUndefined();
    }
  });

  it("so caminhos exatos que o app abre: nunca /apresentacao, /baixar, prefixo ou curinga", () => {
    const caminhos = appConfig.APP_LINK.data.slice(1);
    expect(caminhos.map((d) => Object.keys(d))).toEqual(caminhos.map(() => ["path"]));
    expect(caminhos.map((d) => d.path)).toEqual(appConfig.CAMINHOS_DO_APP);
    expect(appConfig.CAMINHOS_DO_APP).toEqual(["/", "/login", "/register", "/forgot-password"]);
    for (const p of appConfig.CAMINHOS_DO_APP) {
      expect(p).not.toMatch(/apresentacao|baixar|\*/);
    }
    // Cada caminho e uma tela do grupo (auth) (o "/" e o app/index.tsx).
    for (const tela of ["login", "register", "forgot-password"]) {
      expect(fs.existsSync(path.join(raiz, `app/(auth)/${tela}.tsx`))).toBe(true);
    }
    expect(fs.existsSync(path.join(raiz, "app/index.tsx"))).toBe(true);
  });

  it("o app.json nao ganhou intent filter fixo (o App Link vem so do app.config.js)", () => {
    const appJson = JSON.parse(fs.readFileSync(path.join(raiz, "app.json"), "utf8"));
    expect(appJson.expo.android.intentFilters).toBeUndefined();
  });
});

describe("tools/gerar-assetlinks.js", () => {
  it("le os dois SHA-256 separados por virgula, em maiusculas, sem repetir", () => {
    expect(gerador.digitais(`${UPLOAD}, ${ASSINATURA_DA_PLAY.toLowerCase()},${UPLOAD}`)).toEqual([UPLOAD, ASSINATURA_DA_PLAY]);
    expect(gerador.digitais("")).toEqual([]);
    expect(gerador.digitais(undefined)).toEqual([]);
  });

  it("recusa valor que nao e SHA-256 (nao publica um assetlinks quebrado)", () => {
    expect(() => gerador.digitais("AB:CD")).toThrow(/ASSETLINKS_SHA256 invalido: AB:CD/);
    expect(() => gerador.digitais(`${UPLOAD},SHA1:12`)).toThrow(/invalido/);
  });

  it("gera o JSON do com.vupth.partner com as duas digitais", () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "assetlinks-"));
    const arquivo = gerador.gerar(pasta, `${UPLOAD},${ASSINATURA_DA_PLAY}`);
    expect(arquivo).toBe(path.join(pasta, ".well-known", "assetlinks.json"));
    expect(JSON.parse(fs.readFileSync(arquivo!, "utf8"))).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: { namespace: "android_app", package_name: "com.vupth.partner", sha256_cert_fingerprints: [UPLOAD, ASSINATURA_DA_PLAY] },
      },
    ]);
    fs.rmSync(pasta, { recursive: true, force: true });
  });

  it("sem a variavel nao gera nada (preview e dev seguem sem o arquivo)", () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "assetlinks-"));
    expect(gerador.gerar(pasta, undefined)).toBeNull();
    expect(fs.existsSync(path.join(pasta, ".well-known"))).toBe(false);
    fs.rmSync(pasta, { recursive: true, force: true });
  });

  it("o pacote e o do app de producao (app.json) e o gerador fica fora dos scripts (fingerprint)", () => {
    const appJson = JSON.parse(fs.readFileSync(path.join(raiz, "app.json"), "utf8"));
    expect(gerador.PACOTE).toBe(appJson.expo.android.package);
    expect(fs.readFileSync(path.join(raiz, "package.json"), "utf8")).not.toContain("gerar-assetlinks");
  });

  it("_headers: o assetlinks.json sai como JSON", () => {
    const headers = fs.readFileSync(path.join(raiz, "public/_headers"), "utf8");
    const bloco = headers.split("\n\n").find((b) => b.split("\n").includes("/.well-known/assetlinks.json")) ?? "";
    expect(bloco).toContain("Content-Type: application/json");
  });
});

import fs from "fs";
import path from "path";

// maestro-trocar-foto-do-perfil (18/12): a etapa 20 so passa se a foto mudou no servidor, a nova
// abre e a antiga saiu do R2. Roda o script do Maestro com um servidor de mentira.
const ler = (p: string) => fs.readFileSync(path.resolve(__dirname, "../../..", p), "utf8");
const script = ler(".maestro/scripts/foto_do_perfil.js");

function rodar(modo: string, o: { antes?: string; agora: string | null; arquivos?: Record<string, number> }) {
  // Cada leitura do relogio anda 10 s: as esperas do script acabam na hora.
  let t = 0;
  const output: { FOTO_URL?: string } = { FOTO_URL: o.antes };
  const http = {
    post: () => ({ status: 200, body: JSON.stringify({ tokens: { access_token: "t" } }) }),
    get: (url: string) =>
      url.endsWith("/profile/me")
        ? { status: 200, body: JSON.stringify({ profile_image_url: o.agora }) }
        : { status: o.arquivos?.[url.split("?")[0]] ?? 404, body: "" },
  };
  new Function("http", "json", "output", "Date", "API", "SENHA", "EMAIL", "MODO", script)(
    http, JSON.parse, output, { now: () => (t += 10_000) }, "http://api", "s", "e", modo
  );
  return output.FOTO_URL;
}

describe("foto_do_perfil.js", () => {
  it("guarda a foto de antes, ou vazio", () => {
    expect(rodar("antes", { agora: "http://r2/a" })).toBe("http://r2/a");
    expect(rodar("antes", { agora: null })).toBe("");
  });

  it("passa quando a nova abre e a antiga saiu", () => {
    expect(rodar("trocou", { antes: "http://r2/a", agora: "http://r2/b", arquivos: { "http://r2/b": 200 } })).toBe("http://r2/b");
    expect(rodar("trocou", { antes: "", agora: "http://r2/a", arquivos: { "http://r2/a": 200 } })).toBe("http://r2/a");
  });

  it("falha se nao mudou, se a nova nao abre ou se a antiga continua no ar", () => {
    expect(() => rodar("trocou", { antes: "http://r2/a", agora: "http://r2/a" })).toThrow("nao mudou");
    expect(() => rodar("trocou", { antes: "http://r2/a", agora: "http://r2/b" })).toThrow("nao abre");
    expect(() =>
      rodar("trocou", { antes: "http://r2/a", agora: "http://r2/b", arquivos: { "http://r2/a": 200, "http://r2/b": 200 } })
    ).toThrow("antiga continua");
  });
});

it("sem o avatar na galeria, o setup.sh nao roda a etapa 20 (a 2a foto seria pessoal)", () => {
  expect(ler(".maestro/setup.sh")).toContain('if [ "$1" = "etapa_20" ] && ! { avatar_na_galeria && foto_na_frente; }; then');
});

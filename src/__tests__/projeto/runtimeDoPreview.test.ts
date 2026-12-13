import fs from "fs";
import path from "path";

// aviso-de-runtime-no-pr (DEC-359): o PR fica vermelho quando o merge corta o OTA do preview.
const raiz = path.resolve(__dirname, "../../..");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const r = require(path.join(raiz, "tools/runtimeDoPreview.js")) as {
  mapaDeFontes: (s: any[]) => Record<string, string>;
  diferencas: (a: Record<string, string>, b: Record<string, string>) => string[];
  decidir: (base: any, variante: string | undefined, fp: any) => { codigo: number; motivo: string; mudancas: string[] };
  principal: (argv: string[], env: any, gerar: () => any, log: any) => number;
  BASE: string;
};

const FP = {
  hash: "aaaaaaaa1111",
  sources: [
    { type: "file", filePath: "eas.json", hash: "e1" },
    { type: "dir", filePath: "node_modules/expo", hash: "x1" },
  ],
};
const BASE = { hash: FP.hash, buildId: "b1", fontes: r.mapaDeFontes(FP.sources) };

describe("tools/runtimeDoPreview.js", () => {
  it("mesmo hash: 0", () => {
    expect(r.decidir(BASE, "preview", FP).codigo).toBe(0);
  });

  it("eas.json mudou: 1, e diz que corta o OTA (13/12: nada e 'fora do binario')", () => {
    const fp = { hash: "bbbbbbbb2222", sources: [{ ...FP.sources[0], hash: "e2" }, FP.sources[1]] };
    const d = r.decidir(BASE, "preview", fp);
    expect(d.codigo).toBe(1);
    expect(d.motivo).toContain("corta o OTA do preview: precisa de build");
    expect(d.mudancas).toEqual(["mudou: file:eas.json"]);
  });

  it("lista o que entrou e o que saiu", () => {
    expect(r.diferencas({ a: "1", b: "2" }, { a: "1", c: "3" })).toEqual(["novo: c", "saiu: b"]);
    expect(r.mapaDeFontes([{ type: "contents", id: "x", hash: "h" }, { type: "t", name: "n", hash: "g" }])).toEqual({
      "contents:x": "h",
      "t:n": "g",
    });
  });

  it("falha fechado: sem variante preview, sem base ou sem fingerprint", () => {
    expect(r.decidir(BASE, undefined, FP).codigo).toBe(2);
    expect(r.decidir(null, "preview", FP).codigo).toBe(2);
    expect(r.decidir(BASE, "preview", null).codigo).toBe(2);
  });

  it("principal: le a base do arquivo e devolve o codigo; erro ao gerar = 2", () => {
    const log = { log: jest.fn(), error: jest.fn() };
    const base = JSON.parse(fs.readFileSync(r.BASE, "utf8"));
    const igual = { hash: base.hash, sources: [] };
    expect(r.principal([], { APP_VARIANT: "preview" }, () => igual, log)).toBe(0);
    expect(r.principal([], { APP_VARIANT: "preview" }, () => ({ hash: "outro", sources: [] }), log)).toBe(1);
    expect(log.error.mock.calls.join("\n")).toContain("::error title=Runtime do preview::");
    expect(r.principal([], { APP_VARIANT: "preview" }, () => { throw new Error("x"); }, log)).toBe(2);
    expect(r.principal(["--atualizar-base"], {}, () => igual, log)).toBe(2);
  });

  it("a base existe e e de um build (hash e fontes)", () => {
    const base = JSON.parse(fs.readFileSync(r.BASE, "utf8"));
    expect(base.hash).toMatch(/^[0-9a-f]{40}$/);
    expect(Object.keys(base.fontes).length).toBeGreaterThan(10);
  });

  it("o CI roda a conferencia no PR, com APP_VARIANT=preview", () => {
    const ci = fs.readFileSync(path.join(raiz, ".github/workflows/ci.yml"), "utf8");
    const passo = ci.slice(ci.indexOf("name: Runtime do preview (DEC-359)"));
    expect(ci).toContain("name: Runtime do preview (DEC-359)");
    expect(passo).toMatch(/if: github\.event_name == 'pull_request' && github\.base_ref == 'dev'/);
    expect(passo).toContain("APP_VARIANT: preview");
    expect(passo).toContain("run: node tools/runtimeDoPreview.js");
  });
});

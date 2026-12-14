import fs from "fs";
import path from "path";

// alertas-de-seguranca (11/12): o decode-uri-component 0.5.1 é só ESM, e o
// query-string 7 (do expo-router) o pede com require. A ponte em
// shims/decode-uri-component.js devolve a função; sem ela, o require daria
// { default: fn } e a leitura dos parâmetros de rota quebraria.
const ROOT = path.resolve(__dirname, "../../..");
const lerJson = (arquivo: string) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, arquivo), "utf8"));
const maiorOuIgual = (versao: string, minimo: string) => {
  const a = versao.split(".").map(Number);
  const b = minimo.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
};

describe("decode-uri-component corrigido e ligado ao query-string", () => {
  it("o instalado é o 0.5.1 ou mais novo (GHSA-qr28-fpjm-wq7f)", () => {
    const { version } = lerJson("node_modules/decode-uri-component/package.json");
    expect(maiorOuIgual(version, "0.5.1")).toBe(true);
  });

  it("a ponte devolve uma função, não o módulo ESM", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const decode = require("decode-uri-component");
    expect(typeof decode).toBe("function");
    expect(decode("a%20b")).toBe("a b");
    // % inválido: o caminho de reserva, o que o alerta corrigiu
    expect(decode("%E0%A4%A%zz")).toBe("%E0%A4%A%zz");
  });

  it("o query-string do expo-router lê parâmetros com % pela ponte", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const queryString = require("query-string");
    expect(queryString.parse("?nome=Jo%C3%A3o&x=%zz")).toEqual({ nome: "João", x: "%zz" });
  });

  it("o metro manda o pacote para a ponte em todas as plataformas", () => {
    // O metro.config.js não carrega no jest (o metro-config é ESM); confere o texto.
    const metro = fs.readFileSync(path.join(ROOT, "metro.config.js"), "utf8");
    expect(metro).toMatch(
      /if \(moduleName === "decode-uri-component"\) \{\s*return \{\s*type: "sourceFile",\s*filePath: path\.resolve\(__dirname, "shims\/decode-uri-component\.js"\)/,
    );
  });

  it("o jest usa a mesma ponte", () => {
    const { jest } = lerJson("package.json");
    expect(jest.moduleNameMapper["^decode-uri-component$"]).toBe(
      "<rootDir>/shims/decode-uri-component.js",
    );
  });
});

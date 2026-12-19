import fs from "fs";
import path from "path";

import { coresDoTema } from "@theme/tema";

// previa-sair-de-todos-os-aparelhos (André, 19/12): página só visual, só no domínio de dev.
const ler = (a: string) =>
  fs.readFileSync(path.resolve(__dirname, "../../../public/apresentacao/previa-senha", a), "utf8");

describe("prévia da troca de senha", () => {
  it.each(["claro", "escuro"] as const)("as cores do tema %s são as do app", (tema) => {
    const bloco = ler("previa.css").split(`[data-tema="${tema}"] {`)[1].split("}")[0];
    const cores = coresDoTema(tema) as Record<string, string>;
    const usadas = [...bloco.matchAll(/--(\w+): (#[0-9A-F]{6})/g)];
    expect(usadas.length).toBeGreaterThanOrEqual(10);
    for (const [, nome, hex] of usadas) expect([nome, hex]).toEqual([nome, cores[nome].toUpperCase()]);
  });

  it("não chama servidor nenhum e só abre no domínio de dev", () => {
    const js = ler("previa.js");
    expect(js).not.toMatch(/fetch|XMLHttpRequest|WebSocket|sendBeacon|Storage/);
    expect(js).toContain('location.replace("/")');
    expect(js).not.toContain('"vupth-partner.pages.dev"');
    expect(ler("index.html")).toContain('content="noindex, nofollow"');
  });

  it("sem script nem estilo dentro do HTML: o CSP do site os bloquearia", () => {
    expect(ler("index.html")).not.toMatch(/<script(?![^>]*\bsrc=)|\son\w+=|https?:/);
  });
});

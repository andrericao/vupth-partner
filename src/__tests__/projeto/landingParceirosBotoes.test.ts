/**
 * @jest-environment jsdom
 */
import fs from "fs";
import path from "path";

// DEC-366 (botoes-da-apresentacao): "Baixar no Google Play" e "Usar no navegador" com a mesma
// identidade da apresentacao do cliente, nos dois pontos da pagina. Vieram no lugar do selo
// (DEC-264/266) e do link sublinhado (DEC-267). O botao do APK continua fora.

const ROOT = path.resolve(__dirname, "../../..");
const PASTA = path.join(ROOT, "public/apresentacao/parceiros");
const html = fs.readFileSync(path.join(PASTA, "index.html"), "utf8");
const corpo = /<body>([^]*)<\/body>/.exec(html)![1];

type Landing = { CONFIG: Record<string, unknown>; iniciar: () => void };
const PLAY = "https://play.google.com/store/apps/details?id=com.vupth.partner";

function abrir(ua = "Mozilla/5.0 (Linux; Android 14)"): Landing {
  jest.resetModules();
  Object.defineProperty(window.navigator, "userAgent", { value: ua, configurable: true });
  document.body.className = "";
  document.body.innerHTML = corpo;
  // landing.js e um script de pagina (sem import): no jest ele se exporta pelo module.exports.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const landing = require(path.join(PASTA, "landing.js")) as Landing;
  landing.iniciar();
  return landing;
}

const baixar = () => [...document.querySelectorAll<HTMLAnchorElement>("[data-baixar]")];
const botoesDoPlay = () => [...document.querySelectorAll<HTMLAnchorElement>("[data-play]")];

describe("DEC-366 — botoes da landing dos parceiros", () => {
  it("o Google Play esta nos dois pontos da pagina (topo e final), visivel e com o link da loja ja no HTML", () => {
    abrir();
    expect(botoesDoPlay().map((a) => [a.dataset.onde, a.hidden, a.href])).toEqual([
      ["topo", false, PLAY],
      ["final", false, PLAY],
    ]);
  });

  it("nao ha botao do APK, com ou sem JS", () => {
    expect(corpo).not.toMatch(/data-baixar|Baixar para Android|\/baixar"/);
    abrir();
    expect(baixar()).toEqual([]);
  });

  it("o landing.js usa o mesmo link da loja do HTML", () => {
    const landing = abrir();
    expect(landing.CONFIG.linkDoPlay).toBe(PLAY);
  });

  it("o clique no Google Play vira o evento baixar_google_play, com a origem e o ponto", () => {
    window.history.replaceState(null, "", "/?origem=cartao-v2");
    (window as unknown as { vupthEventos?: unknown[] }).vupthEventos = [];
    abrir();
    botoesDoPlay()[1].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    const eventos = (window as unknown as { vupthEventos: { nome: string; dados: unknown }[] }).vupthEventos;
    expect(eventos.find((e) => e.nome === "baixar_google_play")?.dados).toEqual({ origem: "cartao-v2", onde: "final" });
  });

  it("o icone do Google Play e leve e nitido (pelo menos 3x os 20 px mostrados)", () => {
    const png = fs.readFileSync(path.join(PASTA, "google-play-icone.png"));
    expect(png.length).toBeLessThan(5 * 1024);
    expect(png.readUInt32BE(16)).toBe(png.readUInt32BE(20));
    expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(60);
  });

  it("no iPhone o Google Play nao aparece e nao ha App Store (DEC-267): fica o botao do navegador", () => {
    const css = fs.readFileSync(path.join(PASTA, "landing.css"), "utf8");
    expect(css).toMatch(/\.iphone \.botao-play \{ display: none; \}/);
    abrir("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)");
    expect(document.body.classList.contains("iphone")).toBe(true);
    expect(document.querySelectorAll(".selo-app-store")).toHaveLength(0);
    expect([...document.querySelectorAll<HTMLAnchorElement>("[data-web]")].map((a) => a.href)).toEqual([
      "https://parceiro.vupth.com/",
      "https://parceiro.vupth.com/",
    ]);
  });
});

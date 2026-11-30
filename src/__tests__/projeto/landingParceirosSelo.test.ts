/**
 * @jest-environment jsdom
 */
import fs from "fs";
import path from "path";

// DEC-264/266 (so-o-selo-da-play): o download da landing e so o selo oficial "Disponivel no
// Google Play", nos dois pontos da pagina, apontando para a loja. O botao do APK saiu; nunca
// aparecem os dois juntos, nem para quem tem o landing.js antigo no cache.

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
const selos = () => [...document.querySelectorAll<HTMLAnchorElement>("[data-play]")];

describe("DEC-264 — selo do Google Play na landing dos parceiros", () => {
  it("o selo esta nos dois pontos da pagina (topo e final), visivel e com o link da loja ja no HTML", () => {
    abrir();
    expect(selos().map((a) => [a.dataset.onde, a.hidden, a.href])).toEqual([
      ["topo", false, PLAY],
      ["final", false, PLAY],
    ]);
  });

  it("nunca botao e selo juntos: nao ha botao do APK, com ou sem JS", () => {
    expect(corpo).not.toMatch(/data-baixar|Baixar para Android|\/baixar"/);
    abrir();
    expect(baixar()).toEqual([]);
  });

  it("o landing.js usa o mesmo link da loja do HTML", () => {
    const landing = abrir();
    expect(landing.CONFIG.linkDoPlay).toBe(PLAY);
  });

  it("o clique no selo vira o evento baixar_google_play, com a origem e o ponto", () => {
    window.history.replaceState(null, "", "/?origem=cartao-v2");
    (window as unknown as { vupthEventos?: unknown[] }).vupthEventos = [];
    abrir();
    selos()[1].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    const eventos = (window as unknown as { vupthEventos: { nome: string; dados: unknown }[] }).vupthEventos;
    expect(eventos.find((e) => e.nome === "baixar_google_play")?.dados).toEqual({ origem: "cartao-v2", onde: "final" });
  });

  it("o selo e o oficial em pt-BR, servido da pasta, com alt e toque de 48 px ou mais", () => {
    const png = fs.readFileSync(path.join(PASTA, "google-play-pt-br.png"));
    // O PNG de play.google.com/intl/pt-BR/badges, sem mexer: 646 x 250.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([646, 250]);
    // speed-index-parceiros: a pagina usa o mesmo selo em WebP no dobro do tamanho mostrado (414 x 160).
    const webp = fs.readFileSync(path.join(PASTA, "google-play-pt-br.webp"));
    expect(webp.toString("ascii", 0, 4) + webp.toString("ascii", 8, 12)).toBe("RIFFWEBP");
    expect(webp.length).toBeLessThan(png.length / 2);
    expect(webp.toString("ascii", 12, 16)).toBe("VP8X");
    expect([webp.readUIntLE(24, 3) + 1, webp.readUIntLE(27, 3) + 1]).toEqual([414, 160]);
    const imgs = [...html.matchAll(/<a class="selo-google-play"[^>]*><img ([^>]*)><\/a>/g)].map((m) => m[1]);
    expect(imgs).toHaveLength(2);
    for (const img of imgs) {
      expect(img).toMatch(/src="google-play-pt-br\.webp\?v=[0-9a-f]{8}"/);
      expect(img).toContain('alt="Disponível no Google Play"');
      expect(img).toContain('height="80"');
    }
    const css = fs.readFileSync(path.join(PASTA, "landing.css"), "utf8");
    expect(css).toMatch(/\.selo-google-play \{[^}]*min-height: 48px/);
    expect(css).toMatch(/\.selo-google-play img \{ width: 207px; height: 80px; \}/);
  });

  it("no iPhone o selo do Google Play nao aparece e nao ha App Store (DEC-267): fica o link do navegador", () => {
    const css = fs.readFileSync(path.join(PASTA, "landing.css"), "utf8");
    expect(css).toMatch(/\.iphone \.selo-google-play \{ display: none; \}/);
    abrir("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)");
    expect(document.body.classList.contains("iphone")).toBe(true);
    expect(document.querySelectorAll(".selo-app-store")).toHaveLength(0);
    expect([...document.querySelectorAll<HTMLAnchorElement>("[data-web]")].map((a) => a.href)).toEqual([
      "https://parceiro.vupth.com/",
      "https://parceiro.vupth.com/",
    ]);
  });
});

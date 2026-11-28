import fs from "fs";
import path from "path";

// landing-page (Andre, 28/11): a landing dos parceiros em public/apresentacao, pagina
// estatica (HTML, CSS e um JS pequeno) servida em https://vupth.com/apresentacao/parceiros (DEC-257: so no navegador,
// nunca num dominio que um app captura). Fluxo:
// cartao de visita (QR) → landing → baixar o app. Esta guarda trava as regras de
// texto, as cores do tokens.json, o mobile first e o SEO.
const ROOT = path.resolve(__dirname, "../../..");
const ler = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const html = ler("public/apresentacao/parceiros/index.html");
const css = ler("public/apresentacao/parceiros/landing.css");
const svg = ler("public/apresentacao/parceiros/v.svg");
const headers = ler("public/_headers");
const tokens = JSON.parse(ler("src/theme/tokens.json")) as { cor: Record<string, { claro: string }> };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const landing = require(path.join(ROOT, "public/apresentacao/parceiros/landing.js")) as {
  CONFIG: { linkDoApp: string; linkDoWeb: string; linkDoCliente: string; promocaoPropria: boolean; tokenDoAnalytics: string };
  lerOrigem: (b: string) => string;
  ehIphone: (ua: string) => boolean;
  registrar: (nome: string, dados?: object) => void;
};

/** O texto que a pessoa le: sem tags, sem <head>. */
const corpo = html.slice(html.indexOf("<body>"));
const texto = corpo.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("landing dos parceiros — textos", () => {
  it("'fila' so na frase de efeito, com o destaque em 'vida'", () => {
    const filas = texto.match(/[^.]*\bfila\b[^.]*/gi) ?? [];
    expect(filas.map((f) => f.trim())).toEqual(["Tempo sem fila"]);
    expect(corpo).toMatch(/Tempo sem fila\. Tempo pra <span class="marca-texto">vida<\/span>\./);
  });

  it("nunca 'gratis', 'estabelecimento', multa ou punicao; o preco e a frase combinada", () => {
    expect(html).not.toMatch(/gr[aá]tis|estabelecimento|multa|puni[cç][aã]o|bloqueio/i);
    expect(texto).toContain("Sem mensalidade. A taxa só vem com o atendimento.");
  });

  it("o hero e as secoes do mockup, na ordem", () => {
    const ordem = [
      "Sou cliente",
      "Sua loja organizada.",
      "Horário vazio vira atendimento",
      "Feito para quem atende e para quem é dono",
      "Como começar",
      "Quanto custa",
      "Para você e para quem você atende.",
      "contato@vupth.com",
    ].map((t) => texto.indexOf(t));
    expect(ordem.every((i) => i >= 0)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
  });

  it("porta aberta (DEC-256): Android e navegador nos dois lugares; iPhone com o selo da App Store, sem link", () => {
    expect(html).not.toMatch(/só para Android/);
    expect(html.match(/data-baixar data-onde="(topo|final)" href="https:\/\/parceiro\.vupth\.com\/baixar">Baixar para Android</g)).toHaveLength(2);
    expect(html.match(/data-web data-onde="(topo|final)" href="https:\/\/parceiro\.vupth\.com">Usar no navegador</g)).toHaveLength(2);
    const selos = html.match(/<span class="selo-app-store[^"]*" hidden>App Store — em breve<\/span>/g) ?? [];
    expect(selos).toHaveLength(2);
    // No iPhone o Android sai e o navegador vira o botao principal.
    expect(css).toMatch(/\.iphone \[data-baixar\] \{ display: none; \}/);
    expect(css).toMatch(/\.iphone \.botao-contorno-verde \{ background: var\(--green\)/);
  });

  it("DEC-257: mora em vupth.com/apresentacao/parceiros; links do app absolutos; cliente em vupth.com/apresentacao", () => {
    expect(landing.CONFIG).toMatchObject({
      linkDoApp: "https://parceiro.vupth.com/baixar",
      linkDoWeb: "https://parceiro.vupth.com",
      linkDoCliente: "https://vupth.com/apresentacao",
    });
    expect(html.match(/data-link="cliente" href="https:\/\/vupth\.com\/apresentacao"/g)).toHaveLength(2);
    expect(html).toContain('property="og:url" content="https://vupth.com/apresentacao/parceiros"');
    expect(html).toContain('rel="canonical" href="https://vupth.com/apresentacao/parceiros"');
    // Nada aponta para a raiz do dominio onde a pagina e servida (vupth.com e do Client):
    // so caminhos da propria pasta ou enderecos absolutos.
    const locais = [...html.matchAll(/(?:href|src)="(\/[^"]*)"/g)].map((m) => m[1]);
    expect(locais.filter((u) => !u.startsWith("/apresentacao/parceiros/"))).toEqual([]);
    for (const f of ["favicon.svg", "favicon-32.png", "apple-touch-icon.png", "v.svg", "og.png"]) {
      expect(fs.existsSync(path.join(ROOT, "public/apresentacao/parceiros", f))).toBe(true);
    }
  });

  it("rodape: Suporte, Termos, Privacidade e o contato", () => {
    for (const href of ["https://suporte.vupth.com", "https://suporte.vupth.com/termos", "https://suporte.vupth.com/privacidade", "mailto:contato@vupth.com"]) {
      expect(html).toContain(`href="${href}"`);
    }
  });
});

describe("landing dos parceiros — cores, so do tokens.json (claro)", () => {
  const permitidas = new Set(Object.values(tokens.cor).map((c) => c.claro.toUpperCase()));
  const hexes = (s: string) => (s.match(/#[0-9a-f]{6}\b/gi) ?? []).map((h) => h.toUpperCase());

  it("nenhum hex fora dos tokens, no CSS, no HTML e no V", () => {
    const soltos = [...hexes(css), ...hexes(html), ...hexes(svg)].filter((h) => !permitidas.has(h));
    expect(soltos).toEqual([]);
  });

  it("nunca texto green sobre fundo claro: green so como fundo ou sobre forest", () => {
    // As classes que pintam texto de green moram em blocos de fundo forest.
    expect(css).toMatch(/\.verde \{ color: var\(--green\); \}/);
    const usos = corpo.match(/class="[^"]*\bverde\b[^"]*"/g) ?? [];
    expect(usos.length).toBeGreaterThan(0);
    // Cada .verde do HTML esta dentro do topo, do hero ou do rodape (fundo forest).
    const blocos = corpo.split(/<(?:header|section|footer)\b/).slice(1);
    for (const b of blocos) {
      if (/\bverde\b/.test(b.replace(/botao-verde|pilula-verde/g, ""))) {
        expect(b).toMatch(/^ class="(topo|hero|rodape)"/);
      }
    }
  });
});

describe("landing dos parceiros — mobile first e acessibilidade", () => {
  it("botoes e links de toque com altura minima de 48 px", () => {
    const alturas = [...css.matchAll(/min-height: (\d+)px/g)].map((m) => Number(m[1]));
    expect(css).toMatch(/\.botao \{[^}]*min-height: 56px/);
    expect(css).toMatch(/\.rodape a \{[^}]*min-height: 48px/);
    expect(css).toMatch(/\.topo \.link-verde \{[^}]*min-height: 48px/);
    // O selo da App Store (32) nao e link, e o "Iniciar próximo" (46) e desenho, nao botao.
    expect(alturas.filter((a) => a < 48)).toEqual([32, 46]);
  });

  it("tela estreita: botao na largura toda; so a tela larga volta ao desenho de 1280", () => {
    expect(css).toMatch(/\.botao \{[^}]*width: 100%/);
    expect(css).toMatch(/@media \(min-width: 720px\)[\s\S]*\.botao \{ width: auto/);
  });

  it("links de verdade, imagem com texto alternativo e a ilustracao descrita", () => {
    expect(html.match(/data-baixar/g)).toHaveLength(2);
    expect(html.match(/data-web/g)).toHaveLength(2);
    expect(html).not.toMatch(/<div[^>]*onclick/i);
    for (const img of html.match(/<img [^>]*>/g) ?? []) expect(img).toMatch(/alt="/);
    expect(html).toMatch(/role="img" aria-label="Ilustração do app Vupth Parceiros/);
  });
});

describe("landing dos parceiros — SEO e entrega", () => {
  it("lang, title, description, Open Graph com imagem e favicon do V", () => {
    expect(html).toMatch(/<html lang="pt-BR">/);
    expect(html).toMatch(/<meta name="viewport" content="width=device-width, initial-scale=1">/);
    expect(html).toMatch(/<title>[^<]+<\/title>/);
    expect(html).toMatch(/<meta name="description" content="[^"]+">/);
    for (const p of ["og:title", "og:description", "og:image", "og:url"]) expect(html).toContain(`property="${p}"`);
    expect(html).toContain('href="/apresentacao/parceiros/favicon.svg"');
    const og = fs.readFileSync(path.join(ROOT, "public/apresentacao/parceiros/og.png"));
    expect([og.readUInt32BE(16), og.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("fontes com display=swap (Archivo 800, Inter 400/500/600, DM Mono 500) e nenhum script inline", () => {
    expect(html).toContain("family=Archivo:wght@800&amp;family=Inter:wght@400;500;600&amp;family=DM+Mono:wght@500&amp;display=swap");
    expect(html).not.toMatch(/<script>(?!<\/script>)/);
    expect(html).not.toMatch(/react|support\.js/i);
  });

  it("_headers: /parceiros troca o CSP do app pelo da landing (fontes e beacon)", () => {
    const bloco = headers.slice(headers.indexOf("\n/apresentacao/parceiros/*"));
    expect(bloco).toContain("! Content-Security-Policy");
    expect(bloco).toContain("font-src https://fonts.gstatic.com");
    expect(bloco).toContain("style-src 'self' https://fonts.googleapis.com");
    expect(bloco).toContain("script-src 'self' https://static.cloudflareinsights.com");
  });
});

describe("landing dos parceiros — landing.js", () => {
  it("o link do app e configuravel e, sem Play publico, vai ao /baixar do parceiro (APK)", () => {
    expect(landing.CONFIG.linkDoApp).toBe("https://parceiro.vupth.com/baixar");
    expect(ler("public/_redirects")).toMatch(/^\/baixar\s+https:\/\/\S+\/apk\/vupth-parceiro\.apk\s+302/m);
  });

  it("card da promocao propria fica 'Em breve' ate o Andre decidir", () => {
    expect(landing.CONFIG.promocaoPropria).toBe(false);
    expect(html).toMatch(/data-card="promocao"[\s\S]*?<p class="pilula pilula-tint em-breve" hidden>Em breve<\/p>/);
  });

  it("?origem= nao quebra: aceita so letras, numeros, - e _; o resto vira 'direto'", () => {
    expect(landing.lerOrigem("?origem=cartao-v2")).toBe("cartao-v2");
    expect(landing.lerOrigem("?x=1&origem=qr_loja")).toBe("qr_loja");
    expect(landing.lerOrigem("")).toBe("direto");
    expect(landing.lerOrigem("?origem=<script>")).toBe("direto");
    expect(landing.lerOrigem("?origem=%E0%A4%A")).toBe("direto");
    expect(landing.lerOrigem("?origem=" + "a".repeat(41))).toBe("direto");
  });

  it("reconhece o iPhone e o iPad; Android nao", () => {
    expect(landing.ehIphone("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe(true);
    expect(landing.ehIphone("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)")).toBe(true);
    expect(landing.ehIphone("Mozilla/5.0 (Linux; Android 14; SM-A146B)")).toBe(false);
  });

  it("os eventos vao para a fila window.vupthEventos (prontos para o analytics), sem cookie", () => {
    landing.registrar("visita", { origem: "cartao-v2" });
    const alvo = (globalThis as unknown as { window: { vupthEventos: { nome: string; dados: { origem: string } }[] } }).window;
    const ultimo = alvo.vupthEventos[alvo.vupthEventos.length - 1];
    expect(ultimo).toMatchObject({ nome: "visita", dados: { origem: "cartao-v2" } });
    expect(ler("public/apresentacao/parceiros/landing.js")).not.toMatch(/document\.cookie|localStorage/);
  });
});

describe("DEC-257 — regra para sempre: App Link do Partner nunca cobre vupth.com", () => {
  it("nenhum intentFilter/associatedDomains do app.json e do app.config.js aponta para vupth.com (so subdominio)", () => {
    const config = ler("app.json") + ler("app.config.js");
    const hosts = [...config.matchAll(/(?:"host"\s*:\s*"|applinks:)([^"\s,]+)/g)].map((m) => m[1]);
    expect(hosts.filter((h) => /^(\*\.)?vupth\.com$/.test(h))).toEqual([]);
  });
});

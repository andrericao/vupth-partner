import { createHash } from "crypto";
import fs from "fs";
import path from "path";

// landing-page (Andre, 28/11): a landing dos parceiros em public/apresentacao, pagina
// estatica (HTML, CSS e um JS pequeno) servida em https://apresentacao.vupth.com/parceiros (DEC-260; DEC-257: so no navegador,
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
  CONFIG: { linkDoPlay: string; linkDoWeb: string; linkDoCliente: string; promocaoPropria: boolean; tokenDoAnalytics: string };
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

  it("DEC-262: as frases aprovadas pelo Andre, no lugar das antigas", () => {
    const novas = [
      "Menos gente esperando na porta: o cliente garante a vez pelo celular e recebe o aviso quando está quase na hora dele. Atenda por ordem de chegada e agenda, ou só com agenda.",
      "Mostre se está Trabalhando, em Intervalo ou Fora, e marque a hora da refeição",
      'Receba por Pix direto na sua chave e confirme com "Recebi"',
      "Divulgue seu link e traga clientes novos",
      "Acompanhe ao vivo a loja e o atendimento de cada profissional",
      "Você decide quanto da taxa paga e quanto vai no preço do cliente.",
    ];
    for (const f of novas) expect(html).toContain(f);
    for (const velha of ["Status Trabalhando", "confirmação com", "Seu link para divulgar", "Status da loja", "absorver"]) {
      expect(html).not.toContain(velha);
    }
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

  it("porta aberta (DEC-256/366): Play e navegador nos dois lugares, em pilula com icone como no cliente; sem App Store", () => {
    expect(html).not.toMatch(/só para Android/);
    // DEC-266: o download e so o Google Play (o botao do APK saiu).
    expect(html).not.toMatch(/data-baixar|Baixar para Android/);
    expect(html.match(/data-play data-onde="(topo|final)" href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.vupth\.partner"><img src="google-play-icone\.png\?v=[0-9a-f]{8}" alt="" width="20" height="20">Baixar no Google Play<\/a>/g)).toHaveLength(2);
    expect(html.match(/data-web data-onde="(topo|final)" href="https:\/\/parceiro\.vupth\.com"><svg aria-hidden="true"[^]*?<\/svg>Usar no navegador<\/a>/g)).toHaveLength(2);
    // DEC-267: nem no iPhone aparece App Store.
    expect(html).not.toMatch(/App Store|selo-app-store/);
    // DEC-366: o selo e o link sublinhado sairam; os dois sao a mesma pilula do cliente.
    expect(html + css).not.toMatch(/selo-google-play|link-navegador|google-play-pt-br/);
    expect(html.match(/<a class="botao botao-play" data-play data-onde="(topo|final)"/g)).toHaveLength(2);
    expect(html.match(/<a class="botao botao-navegador" data-web data-onde="(topo|final)"/g)).toHaveLength(2);
    const botao = /\n\.botao \{([^}]*)\}/.exec(css)![1];
    expect(botao).toMatch(/border-radius: 999px/);
    expect(botao).toMatch(/border: 1\.5px solid/);
    expect(botao).toMatch(/text-decoration: none/);
    // No iPhone o Google Play sai e o navegador vira o botao cheio.
    expect(css).toMatch(/\.iphone \.botao-play \{ display: none; \}/);
    expect(css).toMatch(/\.iphone \.botao-navegador[^{]*\{ background: var\(--green\)/);
  });

  it("DEC-260: mora em apresentacao.vupth.com/parceiros; arquivos relativos; links do app absolutos; cliente em /clientes", () => {
    expect(landing.CONFIG).toMatchObject({
      linkDoPlay: "https://play.google.com/store/apps/details?id=com.vupth.partner",
      linkDoWeb: "https://parceiro.vupth.com",
      linkDoCliente: "https://apresentacao.vupth.com/clientes",
    });
    expect(html.match(/data-link="cliente" href="https:\/\/apresentacao\.vupth\.com\/clientes"/g)).toHaveLength(2);
    expect(html).toContain('property="og:url" content="https://apresentacao.vupth.com/parceiros/"');
    expect(html).toContain('rel="canonical" href="https://apresentacao.vupth.com/parceiros/"');
    expect(html).not.toMatch(/https:\/\/vupth\.com\//);
    // A mesma pagina responde em dois caminhos (origem /apresentacao/parceiros/ e /parceiros/ no
    // host da apresentacao): nada comeca com "/", os arquivos da pasta sao relativos.
    const locais = [...html.matchAll(/(?:href|src)="(\/[^"]*)"/g)].map((m) => m[1]);
    expect(locais).toEqual([]);
    const relativos = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map((m) => m[1].replace(/\?v=[0-9a-f]+$/, ""));
    expect(relativos.length).toBeGreaterThan(4);
    for (const f of [...relativos, "og.png"]) {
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
    expect(css).toMatch(/\n\.botao \{[^}]*min-height: 52px/);
    expect(css).toMatch(/\.rodape a \{[^}]*min-height: 48px/);
    expect(css).toMatch(/\.topo \.link-verde \{[^}]*min-height: 48px/);
    // O "Iniciar próximo" (46) e desenho, nao botao.
    expect(alturas.filter((a) => a < 48)).toEqual([46]);
  });

  it("tela estreita: os dois botoes na largura toda, um embaixo do outro; a tela larga os poe lado a lado", () => {
    expect(css).toMatch(/\.hero-acao \{[^}]*flex-direction: column; align-items: stretch/);
    expect(css).toMatch(/@media \(min-width: 720px\)[\s\S]*\.hero-acao \{ flex-direction: row/);
  });

  it("links de verdade, imagem com texto alternativo e a ilustracao descrita", () => {
    expect(html.match(/data-play/g)).toHaveLength(2);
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
    expect(html).toContain('href="favicon.svg"');
    const og = fs.readFileSync(path.join(ROOT, "public/apresentacao/parceiros/og.png"));
    expect([og.readUInt32BE(16), og.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("lighthouse: fontes servidas da pasta (Archivo 800, Inter 400/500/600, DM Mono 500), swap e pre-carga; nenhum script inline", () => {
    expect(html).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
    const faces = [...css.matchAll(/@font-face \{[^}]*font-family: "([^"]+)"; font-weight: (\d+);[^}]*font-display: swap; src: url\("(fonts\/[\w-]+\.woff2)"\)/g)];
    expect(faces.map((m) => `${m[1]} ${m[2]}`)).toEqual(["Archivo 800", "Inter 400", "Inter 500", "Inter 600", "DM Mono 500"]);
    for (const m of faces) expect(fs.existsSync(path.join(ROOT, "public/apresentacao/parceiros", m[3]))).toBe(true);
    // O que pinta o hero chega junto com o HTML (CLS da medida do Andre: 0,266).
    for (const f of ["archivo-800", "inter-400", "inter-600"]) {
      expect(html).toContain(`<link rel="preload" href="fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`);
    }
    expect(html).not.toMatch(/<script>(?!<\/script>)/);
    expect(html).not.toMatch(/react|support\.js/i);
  });

  it("speed-index: o landing.css vai inteiro num <style> do HTML (sem ida e volta pelo proxy) e o CSP libera so ele pelo sha256", () => {
    // Falhou? Rode: node tools/landing-parceiros.js
    const style = /<style>([^]*?)<\/style>/.exec(html);
    expect(style).not.toBeNull();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { semComentarios } = require(path.join(ROOT, "tools/landing-parceiros.js")) as { semComentarios: (c: string) => string };
    expect(style![1]).toBe(`\n${semComentarios(css)}\n`);
    expect(style![1]).not.toMatch(/\/\*/);
    expect(html.match(/<style>/g)).toHaveLength(1);
    expect(html).not.toMatch(/rel="stylesheet"/);
    expect(html).not.toMatch(/ style="/);
    // O <style> vem depois das pre-cargas das fontes e antes do script.
    expect(html.indexOf("<style>")).toBeGreaterThan(html.lastIndexOf('rel="preload"'));
    expect(html.indexOf("<style>")).toBeLessThan(html.indexOf("<script"));
    const sha = `'sha256-${createHash("sha256").update(style![1], "utf8").digest("base64")}'`;
    const csps = headers.match(/\/apresentacao\/parceiros(?:\/\*)?\n  ! Content-Security-Policy\n  Content-Security-Policy: [^\n]*/g) ?? [];
    expect(csps).toHaveLength(2);
    for (const c of csps) {
      expect(c).toContain(`style-src 'self' ${sha};`);
      expect(c).not.toMatch(/unsafe-inline/);
    }
  });

  it("speed-index: o tools/landing-parceiros.js nao muda nada (HTML e _headers em dia) e se repete igual", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const tool = require(path.join(ROOT, "tools/landing-parceiros.js")) as {
      montar: (h: string, c: string, hd: string, ler: (f: string) => Buffer) => { html: string; headers: string };
    };
    const lerArq = (f: string) => fs.readFileSync(path.join(ROOT, "public/apresentacao/parceiros", f));
    const r = tool.montar(html, css, headers, lerArq);
    expect(r.html).toBe(html);
    expect(r.headers).toBe(headers);
    // Do HTML antigo (com o <link>) chega no mesmo resultado.
    const antigo = html.replace(/<style>[^]*?<\/style>/, '<link rel="stylesheet" href="landing.css?v=00000000">').replace(/\?v=[0-9a-f]+"/g, '"');
    const semHash = headers.replace(/ 'sha256-[^']+'/g, "");
    expect(tool.montar(antigo, css, semHash, lerArq)).toEqual(r);
  });

  it("lighthouse: landing.js, v.svg e o icone do Google Play pedidos com ?v=<hash do conteudo> (cache de um ano sem servir velho)", () => {
    for (const f of ["landing.js", "v.svg", "google-play-icone.png"]) {
      const hash = createHash("sha256").update(fs.readFileSync(path.join(ROOT, "public/apresentacao/parceiros", f))).digest("hex").slice(0, 8);
      // Falhou? Mudou o arquivo: rode node tools/landing-parceiros.js
      expect(html).toContain(`"${f}?v=${hash}"`);
      expect(html).not.toMatch(new RegExp(`"${f.replace(".", "\\.")}"`));
    }
  });

  it("_headers: /parceiros troca o CSP do app pelo da landing (fontes proprias e beacon)", () => {
    const bloco = headers.slice(headers.indexOf("\n/apresentacao/parceiros/*"));
    expect(bloco).toContain("! Content-Security-Policy");
    expect(bloco).toContain("font-src 'self';");
    expect(bloco).toMatch(/style-src 'self' 'sha256-[A-Za-z0-9+/=]+';/);
    expect(bloco).not.toMatch(/googleapis|gstatic/);
    expect(bloco).toContain("script-src 'self' https://static.cloudflareinsights.com");
    expect(bloco).toContain("connect-src 'self' https://cloudflareinsights.com");
  });

  it("_headers: cache — HTML revalida; fontes e arquivos com ?v= um ano; icones um dia", () => {
    const regra = (r: string) => headers.split("\n\n").find((b) => b.split("\n").includes(r)) ?? "";
    expect(regra("/apresentacao/parceiros")).toContain("Cache-Control: no-cache");
    for (const f of ["fonts/*", "landing.js", "v.svg", "google-play-icone.png"]) {
      expect(regra(`/apresentacao/parceiros/${f}`)).toMatch(/! Cache-Control\n\s+Cache-Control: public, max-age=31536000, immutable/);
    }
    for (const f of ["landing.css", "favicon.svg", "favicon-32.png", "apple-touch-icon.png"]) {
      expect(regra(`/apresentacao/parceiros/${f}`)).toMatch(/! Cache-Control\n\s+Cache-Control: public, max-age=86400/);
    }
  });

  it("o e-mail do rodape fica fora da ofuscacao do Cloudflare (sem o email-decode.min.js na cadeia)", () => {
    expect(html).toMatch(/<!--email_off-->[^]*contato@vupth\.com[^]*<!--\/email_off-->/);
  });
});

describe("landing dos parceiros — landing.js", () => {
  it("o link da loja e configuravel e e o mesmo do HTML (DEC-266); o /baixar segue entregando o APK", () => {
    expect(landing.CONFIG.linkDoPlay).toBe("https://play.google.com/store/apps/details?id=com.vupth.partner");
    expect(landing.CONFIG).not.toHaveProperty("linkDoApp");
    expect(ler("public/baixar.html")).toMatch(/http-equiv="refresh" content="0; url=https:\/\/\S+\/apk\/vupth-parceiro\.apk"/);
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
    // DEC-260: nem o host da apresentacao.
    expect(hosts.filter((h) => /^apresentacao\.vupth\.com$/.test(h))).toEqual([]);
  });
});

// DEC-258 (landing-tecnicamente-correta): hierarquia, contraste medido e leitura no celular.
describe("DEC-258 — hierarquia, contraste e leitura", () => {
  const hex = (n: string) => tokens.cor[n].claro;
  const lum = (h: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const razao = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };

  it("um unico h1; h2 por secao; h3 so depois de h2 (sem pular nivel)", () => {
    const niveis = [...corpo.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
    expect(niveis.filter((n) => n === 1)).toHaveLength(1);
    expect(niveis[0]).toBe(1);
    niveis.forEach((n, i) => i > 0 && expect(n - niveis[i - 1]).toBeLessThanOrEqual(1));
    expect(corpo.match(/<section\b/g)?.length).toBe(niveis.filter((n) => n <= 2).length);
  });

  it("cada par texto/fundo da pagina tem contraste >= 4,5", () => {
    const texto: [string, string][] = [
      ["background", "forest"], // titulos e corpo sobre o forest
      ["green", "forest"], // destaque do h1, "Parceiros", rotulos verdes
      ["greenTint", "forest"], // subtitulos e rodape
      ["forest", "background"], ["forest", "surface"], ["forest", "greenTint"], ["forest", "green"],
      ["textSecondary", "background"], ["textSecondary", "surface"],
    ];
    for (const [t, f] of texto) expect([t, f, razao(hex(t), hex(f)) >= 4.5]).toEqual([t, f, true]);
    // Os botoes (DEC-366): so pares desta lista, no hero (forest) e no final (green).
    expect(css).toMatch(/\.botao-play, [^{]*\{ background: var\(--green\); color: var\(--forest\); \}/);
    expect(css).toMatch(/\.botao-navegador, [^{]*\{ border-color: var\(--background\); color: var\(--background\); \}/);
    expect(css).toMatch(/\.final \.botao-play, [^{]*\{ background: var\(--forest\); color: var\(--green\); \}/);
    expect(css).toMatch(/\.final \.botao-navegador, [^{]*\{ border-color: var\(--forest\); color: var\(--forest\); \}/);
  });

  it("celular: texto >= 16 px fora da ilustracao; titulos na escala do tokens.json (h1 34, h2 28)", () => {
    const base = css.slice(0, css.indexOf("@media (min-width: 720px)"));
    const pequenos = [...base.matchAll(/^(\.[\w-]+)[^{]*\{[^}]*font-size: (\d+)px/gm)]
      .filter((m) => Number(m[2]) < 16 && !m[1].startsWith(".cel-"))
      .map((m) => m[1]);
    expect(pequenos).toEqual([]);
    const escala = (tokens as unknown as { tipografia: { escala: Record<string, { px: number }> } }).tipografia.escala;
    expect(base).toMatch(new RegExp(`\\.hero h1 \\{[^}]*font-size: ${escala.xxxl.px}px`));
    expect(base).toMatch(new RegExp(`^h2 \\{[^}]*font-size: ${escala.xxl.px}px`, "m"));
  });

  it("foco visivel em qualquer fundo e o atributo hidden sempre esconde", () => {
    expect(css).toMatch(/a:focus-visible \{ outline: 3px solid var\(--forest\);[^}]*box-shadow: 0 0 0 6px var\(--green-tint\)/);
    expect(css).toContain("[hidden] { display: none !important; }");
    expect(css).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*scroll-behavior: auto/);
  });
});

// DEC-259 (vislumbre-ao-compartilhar): o link compartilhado mostra capa e frase. O WhatsApp
// nao roda JS: as metatags estao no HTML que o servidor entrega.
describe("DEC-259 — previa dos links do Partner", () => {
  const OG = "https://parceiro.vupth.com/apresentacao/parceiros/og.png";
  const paginas: [string, string, string][] = [
    ["public/apresentacao/parceiros/index.html", "https://apresentacao.vupth.com/parceiros/", "https://apresentacao.vupth.com/parceiros/og.png"],
    ["public/index.html", "https://parceiro.vupth.com/", OG],
    ["public/baixar.html", "https://parceiro.vupth.com/baixar", OG],
  ];

  it.each(paginas)("%s: og:title, description, image absoluta 1200x630, url, site_name, locale e twitter grande", (arq, url, img) => {
    const h = ler(arq);
    const meta = (p: string) => new RegExp(`(?:property|name)="${p}" content="([^"]+)"`).exec(h)?.[1];
    expect(meta("og:title")).toBeTruthy();
    expect(meta("og:description")).toBeTruthy();
    expect(meta("og:url")).toBe(url);
    expect(meta("og:image")).toBe(img);
    expect(meta("og:image:width")).toBe("1200");
    expect(meta("og:image:height")).toBe("630");
    expect(meta("og:site_name")).toBe("Vupth Parceiros");
    expect(meta("og:locale")).toBe("pt_BR");
    expect(meta("twitter:card")).toBe("summary_large_image");
    // As regras de texto valem na previa: nada de gratis, multa ou "estabelecimento".
    expect(h).not.toMatch(/gr[aá]tis|estabelecimento|multa|puni[cç][aã]o/i);
  });

  it("a capa e leve (abaixo de 300 KB) e mede 1200x630", () => {
    const b = fs.readFileSync(path.join(ROOT, "public/apresentacao/parceiros/og.png"));
    expect(b.length).toBeLessThan(300 * 1024);
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("/baixar virou pagina (com a previa) e nao e mais 302 no _redirects", () => {
    expect(ler("public/_redirects")).not.toMatch(/^\/baixar\s/m);
    expect(ler("public/baixar.html")).toMatch(/<a href="https:\/\/\S+\/apk\/vupth-parceiro\.apk">Baixar agora<\/a>/);
  });
});


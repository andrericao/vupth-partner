#!/usr/bin/env node
/* global __dirname, Buffer */
// speed-index-parceiros (29/11): a landing dos parceiros passa pela Pages Function do Client
// (apresentacao.vupth.com/parceiros), entao cada arquivo pedido antes da primeira pintura e mais
// uma ida e volta pelo proxy. O landing.css continua sendo a fonte, mas vai DENTRO do index.html,
// num <style>; o CSP libera so esse bloco pelo sha256. Rode depois de mexer no landing.css,
// no landing.js, no v.svg ou no icone do Google Play:  node tools/landing-parceiros.js
// O jest (landingParceiros.test.ts) falha se o HTML, o hash do CSP ou os ?v= ficarem velhos.
const { createHash } = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PASTA = path.join(ROOT, "public/apresentacao/parceiros");
const HEADERS = path.join(ROOT, "public/_headers");

const hashCurto = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 8);
const hashCsp = (texto) => `'sha256-${createHash("sha256").update(texto, "utf8").digest("base64")}'`;

// Os comentarios ficam no landing.css (fonte); no HTML so as regras, linhas vazias fora.
const semComentarios = (css) =>
  css
    .replace(/\/\*[^]*?\*\//g, "")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== "")
    .join("\n");

function montar(html, css, headers, ler) {
  const bloco = `\n${semComentarios(css)}\n`;
  const novoHtml = html
    .replace(/<link rel="stylesheet" href="landing\.css(?:\?v=[0-9a-f]+)?">|<style>[^]*?<\/style>/, `<style>${bloco}</style>`)
    .replace(/"(landing\.js|v\.svg|google-play-icone\.png)(?:\?v=[0-9a-f]+)?"/g, (m, f) => `"${f}?v=${hashCurto(ler(f))}"`);
  const novosHeaders = headers.replace(
    /(\/apresentacao\/parceiros(?:\/\*)?\n  ! Content-Security-Policy\n  Content-Security-Policy: [^\n]*style-src 'self')(?: 'sha256-[^']+')?/g,
    `$1 ${hashCsp(bloco)}`,
  );
  return { html: novoHtml, headers: novosHeaders, bloco };
}

if (require.main === module) {
  const ler = (f) => fs.readFileSync(path.join(PASTA, f));
  const r = montar(
    fs.readFileSync(path.join(PASTA, "index.html"), "utf8"),
    fs.readFileSync(path.join(PASTA, "landing.css"), "utf8"),
    fs.readFileSync(HEADERS, "utf8"),
    ler,
  );
  fs.writeFileSync(path.join(PASTA, "index.html"), r.html);
  fs.writeFileSync(HEADERS, r.headers);
  console.log(`index.html e _headers atualizados (CSS ${Buffer.byteLength(r.bloco)} bytes no <style>, ${hashCsp(r.bloco)})`);
}

module.exports = { montar, hashCsp, hashCurto, semComentarios };

// links-abrem-o-app (DEC-270, o mesmo desenho do Client na DEC-161): gera o
// /.well-known/assetlinks.json do site, que o Android confere (autoVerify) para abrir os
// links de https://parceiro.vupth.com direto no app de producao.
//
// O SHA-256 do certificado NAO fica no repositorio: vem da variavel ASSETLINKS_SHA256
// (os dois, separados por virgula: a chave de upload e a assinatura da Play), que o Andre
// poe no Cloudflare Pages (projeto do Partner, ambiente Production). Sem a variavel nao
// gera nada: o preview e o dev seguem sem o arquivo.
//
// Uso: node tools/gerar-assetlinks.js [pasta-de-saida]   (padrao: dist)
// Build do Pages (producao): npm run build:web && node tools/gerar-assetlinks.js dist
// (fora dos scripts do package.json de proposito: eles entram no fingerprint, e muda-los
// bloqueia o OTA ate um build nativo novo).
const fs = require("fs");
const path = require("path");

const PACOTE = "com.vupth.partner";
const SHA256 = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

function digitais(valor) {
  const lista = (valor ?? "")
    .split(",")
    .map((d) => d.trim().toUpperCase())
    .filter(Boolean);
  const ruins = lista.filter((d) => !SHA256.test(d));
  if (ruins.length) throw new Error(`ASSETLINKS_SHA256 invalido: ${ruins.join(", ")}`);
  return [...new Set(lista)];
}

function assetlinks(lista) {
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: PACOTE, sha256_cert_fingerprints: lista },
    },
  ];
}

function gerar(saida, valor) {
  const lista = digitais(valor);
  if (!lista.length) return null;
  const pasta = path.join(saida, ".well-known");
  fs.mkdirSync(pasta, { recursive: true });
  const arquivo = path.join(pasta, "assetlinks.json");
  fs.writeFileSync(arquivo, `${JSON.stringify(assetlinks(lista), null, 2)}\n`);
  return arquivo;
}

module.exports = { digitais, assetlinks, gerar, PACOTE };

if (require.main === module) {
  const arquivo = gerar(process.argv[2] ?? "dist", process.env.ASSETLINKS_SHA256);
  console.log(arquivo ? `assetlinks: ${arquivo}` : "assetlinks: sem ASSETLINKS_SHA256, nada gerado");
}

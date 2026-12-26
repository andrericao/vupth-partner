// Le um QR a partir dos quadradinhos, como um leitor de celular: tira a mascara, junta os blocos,
// corrige os erros (Reed-Solomon) e devolve o texto. null = nao deu para ler. So para teste: usa as
// tabelas da biblioteca `qrcode`, que ja desenha o QR do app.
const { Buffer } = require("buffer");
const GF = require("qrcode/lib/core/galois-field");
const EC = require("qrcode/lib/core/error-correction-code");
const Utils = require("qrcode/lib/core/utils");

const ALFA = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

function palavras({ modules, maskPattern }) {
  const n = modules.size;
  const bits = [];
  let sobe = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < n; i++) {
      const lin = sobe ? n - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (!modules.isReserved(lin, c)) bits.push(modules.get(lin, c) ^ (getMask(maskPattern, lin, c) ? 1 : 0));
      }
    }
    sobe = !sobe;
  }
  const saida = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) saida.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  return saida;
}

// As oito mascaras do padrao (a biblioteca nao exporta a conta).
function getMask(m, i, j) {
  return [
    (i + j) % 2 === 0,
    i % 2 === 0,
    j % 3 === 0,
    (i + j) % 3 === 0,
    (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0,
    ((i * j) % 2) + ((i * j) % 3) === 0,
    (((i * j) % 2) + ((i * j) % 3)) % 2 === 0,
    (((i * j) % 3) + ((i + j) % 2)) % 2 === 0,
  ][m];
}

const inverso = (a) => GF.exp(255 - GF.log(a));
const valorEm = (p, x) => p.reduce((s, c) => GF.mul(s, x) ^ c, 0); // p do maior grau ao menor

/** Corrige um bloco; null se ha mais erros do que ele aguenta. */
function corrigir(bloco, ec) {
  const sindromes = Array.from({ length: ec }, (_, i) => valorEm(bloco, GF.exp(i)));
  if (sindromes.every((s) => s === 0)) return bloco;
  // Berlekamp-Massey: o polinomio que aponta onde estao os erros (menor grau primeiro).
  let sigma = [1];
  let antes = [1];
  let L = 0;
  let m = 1;
  let b = 1;
  for (let k = 0; k < ec; k++) {
    let d = sindromes[k];
    for (let i = 1; i <= L; i++) d ^= GF.mul(sigma[i] ?? 0, sindromes[k - i]);
    if (d === 0) {
      m++;
      continue;
    }
    const f = GF.mul(d, inverso(b));
    const nova = sigma.slice();
    antes.forEach((c, i) => (nova[i + m] = (nova[i + m] ?? 0) ^ GF.mul(f, c)));
    for (let i = 0; i < nova.length; i++) nova[i] = nova[i] ?? 0;
    if (2 * L <= k) {
      antes = sigma;
      L = k + 1 - L;
      b = d;
      m = 1;
    } else m++;
    sigma = nova;
  }
  if (L > ec / 2) return null;
  const naOrdem = (p, x) => valorEm(p.slice().reverse(), x);
  const omega = Array.from({ length: ec }, (_, i) => sindromes.slice(0, i + 1).reduce((s, v, j) => s ^ GF.mul(v, sigma[i - j] ?? 0), 0));
  const derivada = sigma.map((c, i) => (i % 2 ? c : 0)).slice(1);
  const certo = bloco.slice();
  let achados = 0;
  for (let pos = 0; pos < bloco.length; pos++) {
    const x = GF.exp(bloco.length - 1 - pos);
    const xi = inverso(x);
    if (naOrdem(sigma, xi) !== 0) continue;
    achados++;
    certo[pos] ^= GF.mul(x, GF.mul(naOrdem(omega, xi), inverso(naOrdem(derivada, xi))));
  }
  if (achados !== L) return null;
  return Array.from({ length: ec }, (_, i) => valorEm(certo, GF.exp(i))).every((s) => s === 0) ? certo : null;
}

function texto(dados, versao) {
  const bits = dados.map((d) => d.toString(2).padStart(8, "0")).join("");
  let i = 0;
  const pega = (n) => parseInt(bits.slice(i, (i += n)), 2);
  const faixa = versao < 10 ? 0 : versao < 27 ? 1 : 2;
  const bytes = [];
  const poe = (s) => bytes.push(...Buffer.from(s));
  while (i + 4 <= bits.length) {
    const modo = pega(4);
    if (modo === 0) break;
    if (modo === 1) {
      let n = pega([10, 12, 14][faixa]);
      for (; n > 0; n -= 3) poe(String(pega([0, 4, 7, 10][Math.min(n, 3)])).padStart(Math.min(n, 3), "0"));
    } else if (modo === 2) {
      let n = pega([9, 11, 13][faixa]);
      for (; n > 1; n -= 2) {
        const v = pega(11);
        poe(ALFA[Math.floor(v / 45)] + ALFA[v % 45]);
      }
      if (n) poe(ALFA[pega(6)]);
    } else if (modo === 4) {
      for (let n = pega([8, 16, 16][faixa]); n > 0; n--) bytes.push(pega(8));
    } else return null;
  }
  return Buffer.from(bytes).toString("utf8");
}

/** `qr` e o que `QRCode.create` devolve, com os quadradinhos ja estragados pelo teste. */
function lerQr(qr) {
  const total = Utils.getSymbolTotalCodewords(qr.version);
  const deCorrecao = EC.getTotalCodewordsCount(qr.version, qr.errorCorrectionLevel);
  const quantos = EC.getBlocksCount(qr.version, qr.errorCorrectionLevel);
  const ec = deCorrecao / quantos;
  const curtos = quantos - (total % quantos);
  const tam = Math.floor(total / quantos) - ec;
  const blocos = Array.from({ length: quantos }, () => []);
  const lidas = palavras(qr);
  let k = 0;
  for (let i = 0; i <= tam; i++) blocos.forEach((b, j) => (i < tam || j >= curtos) && b.push(lidas[k++]));
  for (let i = 0; i < ec; i++) blocos.forEach((b) => b.push(lidas[k++]));
  const certos = blocos.map((b) => corrigir(b, ec));
  if (certos.some((b) => !b)) return null;
  return texto(certos.flatMap((b) => b.slice(0, b.length - ec)), qr.version);
}

module.exports = { lerQr };

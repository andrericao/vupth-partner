/* global __dirname */
// aviso-de-runtime-no-pr (DEC-359, 13/12): no PR, o CI compara o runtime do preview (o fingerprint
// com APP_VARIANT=preview) com o do APK preview INSTALADO, guardado em fingerprint-do-preview.json.
// Mudou: o check fica vermelho com o que mudou — este merge corta o OTA do preview e precisa de build.
// O tools/guarda-ota.sh so avisava em amarelo, DEPOIS do merge, e aceitava qualquer build do canal.
//
// 13/12: o perfil teste no eas.json (#210) mudou o runtime e o preview instalado parou de receber
// OTA; nada avisou antes do merge. Aqui NADA e "fora do binario": o eas.json entra no fingerprint
// (easBuild) e muda o runtime igual a uma lib nativa.
//
// Uso:   APP_VARIANT=preview node tools/runtimeDoPreview.js
//        (sai 0 = o mesmo runtime; 1 = mudou, precisa de build; 2 = nao consegui comparar)
// Build novo do preview instalado? Do commit dele, grave a base e commite:
//        APP_VARIANT=preview node tools/runtimeDoPreview.js --atualizar-base <id-do-build>
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const RAIZ = path.resolve(__dirname, "..");
const BASE = path.join(RAIZ, "fingerprint-do-preview.json");

/** {tipo:chave -> hash} a partir da lista `sources` do @expo/fingerprint. */
function mapaDeFontes(sources) {
  const mapa = {};
  for (const s of sources) mapa[`${s.type}:${s.filePath || s.id || s.name}`] = s.hash;
  return mapa;
}

/** O que mudou entre a base (do build instalado) e o projeto de agora. */
function diferencas(base, atual) {
  const mudou = [];
  for (const k of Object.keys(atual)) {
    if (!(k in base)) mudou.push(`novo: ${k}`);
    else if (base[k] !== atual[k]) mudou.push(`mudou: ${k}`);
  }
  for (const k of Object.keys(base)) if (!(k in atual)) mudou.push(`saiu: ${k}`);
  return mudou.sort();
}

/** Decide: { codigo, motivo, mudancas }. Falha fechado em qualquer entrada invalida. */
function decidir(base, variante, fp) {
  if (variante !== "preview") {
    return { codigo: 2, motivo: "rode com APP_VARIANT=preview (sem ela o hash e o da producao)", mudancas: [] };
  }
  if (!base || typeof base.hash !== "string" || !base.fontes) {
    return { codigo: 2, motivo: "sem a base do preview instalado (fingerprint-do-preview.json invalido ou ausente)", mudancas: [] };
  }
  if (!fp || typeof fp.hash !== "string" || !Array.isArray(fp.sources)) {
    return { codigo: 2, motivo: "nao consegui gerar o fingerprint do projeto", mudancas: [] };
  }
  if (fp.hash === base.hash) {
    return { codigo: 0, motivo: `o runtime e o do preview instalado (${base.hash.slice(0, 8)})`, mudancas: [] };
  }
  return {
    codigo: 1,
    motivo: `este merge corta o OTA do preview: precisa de build (runtime ${base.hash.slice(0, 8)} -> ${fp.hash.slice(0, 8)})`,
    mudancas: diferencas(base.fontes, mapaDeFontes(fp.sources)),
  };
}

function gerarFingerprint() {
  const bin = path.join(RAIZ, "node_modules", ".bin", "fingerprint");
  const saida = execFileSync(bin, ["fingerprint:generate", "--platform", "android"], {
    cwd: RAIZ,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(saida);
}

function principal(argv, env = process.env, gerar = gerarFingerprint, log = console) {
  try {
    if (argv[0] === "--atualizar-base") {
      if (env.APP_VARIANT !== "preview") {
        log.error("BLOQUEADO: rode com APP_VARIANT=preview.");
        return 2;
      }
      const fp = gerar();
      const base = { hash: fp.hash, buildId: argv[1] || null, fontes: mapaDeFontes(fp.sources) };
      fs.writeFileSync(BASE, JSON.stringify(base, null, 2) + "\n");
      log.log(`base gravada: ${fp.hash} (build ${base.buildId ?? "?"})`);
      return 0;
    }
    let base = null;
    try {
      base = JSON.parse(fs.readFileSync(BASE, "utf8"));
    } catch {
      base = null;
    }
    let fp = null;
    try {
      fp = gerar();
    } catch {
      fp = null;
    }
    const r = decidir(base, env.APP_VARIANT, fp);
    if (r.codigo === 0) log.log(`OK: ${r.motivo}.`);
    else {
      log.error(`::error title=Runtime do preview::${r.motivo}.`);
      for (const m of r.mudancas) log.error(`  - ${m}`);
      if (r.codigo === 1) log.error("Faça o build do preview depois do merge e grave a base (--atualizar-base).");
    }
    return r.codigo;
  } catch (e) {
    log.error(`BLOQUEADO: erro inesperado (${e && e.message}).`);
    return 2;
  }
}

module.exports = { mapaDeFontes, diferencas, decidir, principal, BASE };
if (require.main === module) process.exit(principal(process.argv.slice(2)));

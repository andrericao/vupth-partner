// O fingerprint e o que decide qual OTA chega a qual build (runtimeVersion por fingerprint,
// DEC-152). So pode mudar quando muda o NATIVO.
//
// `extra` do app.json/app.config.js leva o `commit` do codigo (app.config.js): ele muda a cada
// commit, e com ele no hash NENHUM OTA casaria com NENHUM build (provado em 01/11: um commit
// vazio mudava o hash). `extra` e dado de JavaScript, nao entra no binario: fica fora.
//
// `version` e `android.versionCode` tambem ficam fora (DEC-242, 25/11): o production sobe o
// versionCode sozinho (autoIncrement) e o prod-apk nao, entao o mesmo nativo saia com um
// runtime por build (23/11: versionCode 6 -> 13c461f, 7 -> dd5b00a, 8 -> 3c536f9) e o OTA da
// main nao chegava a ninguem. O numero da versao nao muda o nativo: nao entra no hash.
const { SourceSkips } = require("@expo/fingerprint");

module.exports = {
  sourceSkips: SourceSkips.ExpoConfigExtraSection | SourceSkips.ExpoConfigVersions,
};

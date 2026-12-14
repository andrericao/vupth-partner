// Identidade de cada variante do app.
//
// O `app.json` continua sendo a fonte de tudo — o Expo le ele primeiro e
// entrega aqui como `config`. Este arquivo so troca DUAS coisas, e so quando
// o build e de uma variante de teste: o `package`/`bundleIdentifier` e o nome
// que aparece embaixo do icone.
//
// Por que: o Android identifica app pelo `package`. Dois builds com o mesmo id
// sao o MESMO app, entao instalar o APK de teste desinstalava o de producao (e
// vice-versa). Com sufixo, os tres convivem:
//
//   development -> com.vupth.partner.dev      "VUPTH dev"      Render, Metro local
//   preview     -> com.vupth.partner.preview  "VUPTH preview"  Render, OTA da dev
//   teste       -> com.vupth.partner.teste    "VUPTH teste"    Render, OTA da branch do item
//   producao    -> com.vupth.partner          "Vupth Parceiros" Railway, OTA da main
//
// A variante vem de `APP_VARIANT` (eas.json, env do perfil: o eas-cli a aplica ate no
// calculo LOCAL do fingerprint, e o `eas update` do CI a recebe do passo do workflow)
// ou, na falta dela, de `EAS_BUILD_PROFILE`, que so existe DENTRO do servidor do EAS.
// Sem isso o fingerprint local e o do EAS divergiam (package e nome diferentes) e o
// build parava em "Configure expo-updates" (01/11). Sem nenhuma das duas, vale o
// app.json como esta.
const { execSync } = require("child_process");

const VARIANTES = {
  development: { sufixo: ".dev", nome: "VUPTH dev" },
  preview: { sufixo: ".preview", nome: "VUPTH preview" },
  // app-de-teste (DEC-349, como o Client): a branch de um item no aparelho, antes do merge,
  // pelo canal "teste" (tools/ota-teste.sh). O google-services dele e um arquivo a parte: o
  // google-services.json fica como esta, sem mexer no preview instalado.
  teste: { sufixo: ".teste", nome: "VUPTH teste", googleServicesFile: "./google-services-teste.json" },
};

// O commit do codigo, em `extra.commit`: a bateria Maestro confere que o app
// instalado e o codigo esperado (bateria-confere-versao, Andre 03/10). No EAS
// Build nao ha .git — o EAS carimba EAS_BUILD_GIT_COMMIT_HASH; no `eas update`
// (roda aqui) vale o git local. Sem nenhum dos dois, segue sem o carimbo.
function commitDoCodigo() {
  const doEas = process.env.EAS_BUILD_GIT_COMMIT_HASH;
  if (doEas) return doEas.slice(0, 7);
  try {
    return String(execSync("git rev-parse --short=7 HEAD", { stdio: ["ignore", "pipe", "ignore"] })).trim();
  } catch {
    return null;
  }
}

// links-abrem-o-app (DEC-270, como o Client na DEC-161): um link https://parceiro.vupth.com abre o
// app de PRODUCAO, se instalado; sem o app, o navegador abre o site. `autoVerify` faz o Android
// conferir o /.well-known/assetlinks.json do dominio (tools/gerar-assetlinks.js).
// - So os caminhos exatos que o app abre (o inicio e o acesso). Nunca /apresentacao nem /baixar,
//   e nunca vupth.com (DEC-257): esses seguem no navegador. Caminho exato (path, nao pathPrefix):
//   nenhum caminho que o app nao conhece chega a ele.
// - So na producao (production e prod-apk), nunca no preview/dev (DEC-180). A regra e "sem
//   variante de teste", e nao "EAS_BUILD_PROFILE=production": o `eas update` da main no CI nao
//   tem perfil, e o fingerprint dele precisa sair igual ao do build (DEC-152).
const DOMINIO_DO_APP = "parceiro.vupth.com";
const CAMINHOS_DO_APP = ["/", "/login", "/register", "/forgot-password"];
const APP_LINK = {
  action: "VIEW",
  autoVerify: true,
  data: [{ scheme: "https", host: DOMINIO_DO_APP }, ...CAMINHOS_DO_APP.map((p) => ({ path: p }))],
  category: ["BROWSABLE", "DEFAULT"],
};

// reverter-filtro-de-links (DEC-295, Andre 02/12): DESLIGADO ate o AAB novo do acesso a
// producao. O filtro muda o runtime da producao (b987de64 -> 177d4fc2) e os testadores do
// teste fechado deixariam de receber OTA. Religar (true) so junto com o AAB novo.
const APP_LINK_LIGADO = false;

module.exports = ({ config }) => {
  const commit = commitDoCodigo();
  if (commit) config = { ...config, extra: { ...config.extra, commit } };

  const variante = VARIANTES[process.env.APP_VARIANT ?? process.env.EAS_BUILD_PROFILE];
  if (!variante) {
    if (!APP_LINK_LIGADO) return config;
    return {
      ...config,
      android: { ...config.android, intentFilters: [...(config.android?.intentFilters ?? []), APP_LINK] },
    };
  }

  return {
    ...config,
    name: variante.nome,
    android: {
      ...config.android,
      package: `${config.android.package}${variante.sufixo}`,
      ...(variante.googleServicesFile ? { googleServicesFile: variante.googleServicesFile } : {}),
    },
    ios: {
      ...config.ios,
      bundleIdentifier: `${config.ios.bundleIdentifier}${variante.sufixo}`,
    },
  };
};

module.exports.APP_LINK = APP_LINK;
module.exports.APP_LINK_LIGADO = APP_LINK_LIGADO;
module.exports.CAMINHOS_DO_APP = CAMINHOS_DO_APP;

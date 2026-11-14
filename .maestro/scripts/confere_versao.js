// Confere, antes de a bateria comecar, que o app instalado e o codigo
// esperado (bateria-confere-versao, Andre 03/10). O app mostra o commit no
// rodape da tela de entrada (app-commit); o setup.sh passa o esperado.
//
// Entradas (env do runScript): COMMIT (esperados, separados por virgula — o
// setup.sh passa os da origin/dev desde o ultimo OTA), INSTALADO (da tela)

var esperados = String(typeof COMMIT === "undefined" ? "" : COMMIT)
  .split(",")
  .map(function (c) { return c.trim(); })
  .filter(function (c) { return c; });
var instalado = String(typeof INSTALADO === "undefined" ? "" : INSTALADO).trim();

// maestro-emergencia (14/11, rodada 070049): o nome do app mudou (e89dede), o
// runtime por fingerprint mudou junto e o APK instalado deixou de receber OTA. A
// 00 dizia "publique o OTA", que ja estava publicado. Agora o setup.sh passa o
// runtime do ultimo OTA (RUNTIME_OTA) e a tela da o do APK (RUNTIME_INSTALADO):
// diferentes, a causa e o BUILD, e a mensagem diz isso.
function limpo(v) {
  var t = String(typeof v === "undefined" || v === null ? "" : v).trim();
  return t === "undefined" || t === "null" ? "" : t;
}
var runtimeOta = limpo(typeof RUNTIME_OTA === "undefined" ? "" : RUNTIME_OTA);
var runtimeInstalado = limpo(typeof RUNTIME_INSTALADO === "undefined" ? "" : RUNTIME_INSTALADO);
if (runtimeOta && /^[0-9a-f]{40}$/.test(runtimeInstalado) && runtimeOta !== runtimeInstalado) {
  throw new Error(
    "BUILD NOVO — o APK instalado (runtime " + runtimeInstalado.slice(0, 8) + ", commit " + (instalado || "?") +
    ") nao recebe o OTA da dev (runtime " + runtimeOta.slice(0, 8) +
    "): o nativo mudou. Gere e instale o APK de preview (eas build -p android --profile preview) e rode de novo."
  );
}

// Rodada fora do setup.sh (maestro test direto): sem o esperado, nao ha o que
// conferir — avisa e segue, em vez de parar a bateria (Client parou assim, 03/10).
if (!esperados.length) {
  console.log("AVISO: sem COMMIT esperado (rodada fora do setup.sh) — versao nao conferida; instalado: " + (instalado || "(sem commit)"));
  output.COMMIT_CONFERIDO = "";
} else {
var confere = esperados.some(function (esperado) {
  return instalado && (instalado.indexOf(esperado) === 0 || esperado.indexOf(instalado) === 0);
});
if (!confere) {
  throw new Error(
    "VERSAO ERRADA — instalado: " + (instalado || "(sem commit)") + " · esperado: " + esperados.join(" ou ") +
    (runtimeInstalado ? " · runtime do APK: " + runtimeInstalado.slice(0, 8) : "") +
    (runtimeOta ? " · runtime do OTA: " + runtimeOta.slice(0, 8) : "") +
    ". Publique o OTA da dev (ou instale o APK certo) e rode de novo."
  );
}
output.COMMIT_CONFERIDO = instalado;
}

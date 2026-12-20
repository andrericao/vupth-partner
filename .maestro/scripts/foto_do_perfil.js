// maestro-trocar-foto-do-perfil: confere pela API a foto do perfil (a URL e os arquivos no R2).
// Entradas: API, SENHA, EMAIL, MODO
//   "antes"  guarda a URL de agora (vazia se nao ha foto)
//   "trocou" espera a URL mudar, a nova abrir e a antiga (se havia) dar 404 (ate 90 s no total)
// Saida: output.FOTO_URL
function ocupado(ms) {
  var ate = Date.now() + ms;
  while (Date.now() < ate) {}
}

function entrar() {
  for (var vez = 0; vez < 4; vez++) {
    var r = http.post(API + "/auth/login", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: EMAIL, password: SENHA })
    });
    if (r.status < 300) return json(r.body).tokens.access_token;
    if (r.status !== 429) throw new Error("foto: login -> " + r.status);
    ocupado(32000);
  }
  throw new Error("foto: login -> 429");
}

var token = entrar();

function urlDeAgora() {
  var r = http.get(API + "/profile/me", { headers: { Authorization: "Bearer " + token } });
  if (r.status >= 300) throw new Error("foto: GET /profile/me -> " + r.status);
  return json(r.body).profile_image_url || "";
}

// "?v=" muda a cada pedido: a copia guardada na borda da Cloudflare nao conta.
function statusDoArquivo(url) {
  return http.get(url + "?v=" + Date.now()).status;
}

if (MODO === "antes") {
  output.FOTO_URL = urlDeAgora();
} else {
  var antiga = output.FOTO_URL || "";
  var limite = Date.now() + 90000;
  var nova = urlDeAgora();
  while ((!nova || nova === antiga) && Date.now() < limite) {
    ocupado(3000);
    nova = urlDeAgora();
  }
  if (!nova || nova === antiga) throw new Error("foto: a foto do perfil nao mudou no servidor");
  var st = statusDoArquivo(nova);
  if (st !== 200) throw new Error("foto: a foto nova nao abre -> " + st);
  if (antiga) {
    var velha = statusDoArquivo(antiga);
    while (velha !== 404 && Date.now() < limite) {
      ocupado(3000);
      velha = statusDoArquivo(antiga);
    }
    if (velha !== 404) throw new Error("foto: a antiga continua no servidor -> " + velha);
  }
  output.FOTO_URL = nova;
}

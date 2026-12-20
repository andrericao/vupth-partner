// atendimento-travado (Andre, 20/12): o atendimento em curso termina FORA do aparelho (pela API, com a
// conta do profissional), como em outro celular. O app ainda tem a copia dele na tela.
// Entradas (env do runScript): API, EMAIL_PROF, SENHA
function pedir(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  var r = http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : undefined });
  if (r.status >= 300) throw new Error(metodo + " " + url + " -> " + r.status + " " + r.body);
  return r.body ? json(r.body) : null;
}

var token = pedir("POST", "/auth/login", { email: EMAIL_PROF, password: SENHA }).tokens.access_token;
var prof = pedir("GET", "/professional/me", null, token);
var loja = pedir("GET", "/establishment/id/" + prof.establishment_id + "/professionals-with-queue", null, token);
var atual = null;
for (var i = 0; i < loja.professionals.length; i++) {
  if (loja.professionals[i].id === prof.id) atual = loja.professionals[i].current_attendance;
}
if (!atual) throw new Error("nao ha atendimento em curso para finalizar");
pedir("PATCH", "/attendances/" + atual.id + "/finish", {}, token);

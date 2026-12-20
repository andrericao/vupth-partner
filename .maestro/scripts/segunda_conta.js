// conferir-dados-ao-sair: um profissional novo, sem loja nem atendimento. Entradas: API, SENHA.
// Usa output.TAG. Saida: output.EMAIL_PROF2
var email = "prof2_m" + output.TAG + "@teste.com";

function pedir(url, corpo, token, aceita) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  for (var vez = 0; vez < 4; vez++) {
    var r = http.post(API + url, { headers: headers, body: JSON.stringify(corpo) });
    if (r.status < 300 || r.status === aceita) return r;
    if (r.status !== 429) throw new Error("segunda conta: POST " + url + " -> " + r.status + " " + r.body);
    var ate = Date.now() + 32000;
    while (Date.now() < ate) {}
  }
  throw new Error("segunda conta: POST " + url + " -> 429");
}

// 409: a conta ja existe (a etapa rodou de novo com a mesma TAG).
pedir("/auth/register", { email: email, password: SENHA }, null, 409);
var token = json(pedir("/auth/login", { email: email, password: SENHA }).body).tokens.access_token;
pedir("/professional/register", { name: "Outro" + output.TAG, specialty: "NAIL_TECH" }, token, 409);
output.EMAIL_PROF2 = email;

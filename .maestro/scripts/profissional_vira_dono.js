// troca-de-perfil (DEC-437): o profissional sai da loja de outra pessoa (DEC-513: sem isso o servidor
// recusa, 409 LEAVE_ESTABLISHMENT_FIRST), cria a propria loja, aberta 24 h, e atende nela: fica com os
// dois papeis. Fica Fora: so assim entra pedido de atendimento.
// Entradas: API, EMAIL_PROF, SENHA, TAG.

function pedir(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  var r = http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : undefined });
  if (r.status >= 300) throw new Error(metodo + " " + url + " -> " + r.status + " " + r.body);
  return r.body ? json(r.body) : null;
}

// Login de novo a cada papel ganho: o token carrega OWNER/PROFESSIONAL.
function entrar() {
  return pedir("POST", "/auth/login", { email: EMAIL_PROF, password: SENHA }).tokens.access_token;
}

var token = entrar();
pedir("PATCH", "/professional/me/status", { status: "OFF" }, token);
pedir("DELETE", "/professional/me/establishment", null, token);
var loja = pedir("POST", "/establishment/quick-create", { name: "Loja D" + TAG, serviceType: "BARBER" }, token);
token = entrar();
var dias = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
pedir("PUT", "/establishment/" + loja.id + "/hours/weekly", {
  days: dias.map(function (d) { return { day: d, closed: false, opens: "00:00", closes: "00:00" }; })
}, token);
pedir("POST", "/professional/affiliate", { establishmentId: loja.id }, token);

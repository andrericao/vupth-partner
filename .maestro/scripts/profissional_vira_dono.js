// troca-de-perfil (DEC-437): o profissional ja vinculado cria a propria loja (o papel OWNER se soma
// ao PROFESSIONAL; o vinculo nao muda) e fica Fora: so assim entra pedido de atendimento.
// Entradas: API, EMAIL_PROF, SENHA, TAG.

function pedir(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  var r = http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : undefined });
  if (r.status >= 300) throw new Error(metodo + " " + url + " -> " + r.status + " " + r.body);
  return r.body ? json(r.body) : null;
}

var token = pedir("POST", "/auth/login", { email: EMAIL_PROF, password: SENHA }).tokens.access_token;
pedir("PATCH", "/professional/me/status", { status: "OFF" }, token);
pedir("POST", "/establishment/quick-create", { name: "Loja D" + TAG, serviceType: "BARBER" }, token);

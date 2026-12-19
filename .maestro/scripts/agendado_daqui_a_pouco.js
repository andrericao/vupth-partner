// iniciar-antes-sem-codigo (DEC-378): o cliente com app marca um horario para daqui a 14 minutos.
// Faltando 15 ou menos, o servidor poe o agendado na fila em segundos.
// Entradas: API, EMAIL_PROF, SENHA, TAG. Saidas: output.AGENDADO (nome no card), output.CODIGO_LIGADO.

function pedir(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  var r = http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : undefined });
  if (r.status >= 300) throw new Error(metodo + " " + url + " -> " + r.status + " " + r.body);
  return r.body ? json(r.body) : null;
}

function entrar(email) {
  return pedir("POST", "/auth/login", { email: email, password: SENHA }).tokens.access_token;
}

var tokenProf = entrar(EMAIL_PROF);
var prof = pedir("GET", "/professional/me", null, tokenProf);
var servicos = pedir("GET", "/professional/" + prof.id + "/service-items", null, tokenProf);
var recursos = pedir("GET", "/features/me", null, tokenProf);
output.CODIGO_LIGADO = recursos && recursos.enabled && recursos.enabled.indexOf("codigo_de_inicio") >= 0 ? "1" : "0";

// O e-mail leva a hora: a etapa repetida cria outro cliente, sem cair no "ja esta na fila".
var email = "client_" + TAG + "_" + String(Date.now()).slice(-6) + "@teste.com";
output.AGENDADO = "Agendado" + String(Date.now()).slice(-6);
pedir("POST", "/auth/register", { email: email, password: SENHA });
var token = entrar(email);
pedir("PATCH", "/profile/general-infos", { first_name: output.AGENDADO }, token);
pedir("POST", "/attendances/intentions", {
  professionalId: prof.id,
  serviceItemIds: [servicos[0].id],
  desiredTime: new Date(Date.now() + 14 * 60000).toISOString()
}, token);

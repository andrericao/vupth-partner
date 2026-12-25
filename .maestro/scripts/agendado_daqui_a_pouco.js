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

// cpf-do-cliente (DEC-522): com o Asaas ligado, o cliente sem CPF nao entra na fila nem agenda (409
// CPF_REQUIRED). O CPF e o de teste, o mesmo das outras equipes. A resposta nao para a etapa: a rota pode ainda nao
// existir no servidor, e, se o CPF fizer falta de verdade, a entrada na fila logo abaixo falha com o motivo.
function informarCpf(token) {
  var r = http.request(API + "/clients/me/cpf", {
    method: "PUT",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
    body: JSON.stringify({ cpf: "52998224725" })
  });
  if (r.status >= 300) console.log("CPF do cliente nao guardado: " + r.status);
}

var tokenProf = entrar(EMAIL_PROF);
var prof = pedir("GET", "/professional/me", null, tokenProf);
var servicos = pedir("GET", "/professional/" + prof.id + "/service-items", null, tokenProf);
var recursos = pedir("GET", "/features/me", null, tokenProf);
output.CODIGO_LIGADO = recursos && recursos.enabled && recursos.enabled.indexOf("codigo_de_inicio") >= 0 ? "1" : "0";

// Log 2026-12-21_101819 (22.01): o servidor recusa o horario fora da agenda do profissional
// (422 INTENTION_OUTSIDE_PROFESSIONAL_HOURS). O profissional novo da rodada nao tem agenda:
// a semana inteira, 24 h, e hoje aberto a partir dela (hoje no fuso de Brasilia).
var dias = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
pedir("PUT", "/professional/me/hours/weekly", {
  days: dias.map(function (d) { return { day: d, closed: false, opens: "00:00", closes: "00:00" }; })
}, tokenProf);
var hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
pedir("POST", "/professional/me/hours/open", { repeat_default: true, from: hoje, to: hoje }, tokenProf);

// O e-mail leva a hora: a etapa repetida cria outro cliente, sem cair no "ja esta na fila".
var email = "client_" + TAG + "_" + String(Date.now()).slice(-6) + "@teste.com";
output.AGENDADO = "Agendado" + String(Date.now()).slice(-6);
pedir("POST", "/auth/register", { email: email, password: SENHA });
var token = entrar(email);
pedir("PATCH", "/profile/general-infos", { first_name: output.AGENDADO }, token);
informarCpf(token);
pedir("POST", "/attendances/intentions", {
  professionalId: prof.id,
  serviceItemIds: [servicos[0].id],
  desiredTime: new Date(Date.now() + 14 * 60000).toISOString()
}, token);

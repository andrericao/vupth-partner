// Poe clientes na fila do profissional pela API do staging — o papel do app do
// client, para a bateria nao depender dele.
//
// Entradas (env do runScript): API, EMAIL_PROF, SENHA, TAG, QTD e, opcional,
// PELO_ANDRE ("1" na bateria supervisionada com os dois usuarios, DEC-15): o
// ULTIMO cliente so ganha a conta e o nome — quem entra na fila e o Andre,
// pelo app Client, no segundo celular.
// Saidas: output.CLIENTE1..N (primeiro nome, como aparece no card), output.CODIGO1..N (o codigo
// de inicio do cliente) output.ERRADO1..N (um codigo errado) e output.CODIGO_LIGADO ("1" ou "0")

function pedir(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  var r = http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : (metodo === "GET" || metodo === "DELETE" ? undefined : "{}") });
  if (r.status >= 300) throw new Error(metodo + " " + url + " -> " + r.status + " " + r.body);
  return r.body ? json(r.body) : null;
}

// Log 2026-12-10_133950: a etapa repetida (conexao perdida) cadastrava o mesmo
// e-mail de novo e o 409 parava a fumaca. O que ja existe nao e erro.
function pedirSeNaoHouver(metodo, url, corpo, token, codigos) {
  try {
    return pedir(metodo, url, corpo, token);
  } catch (e) {
    for (var c = 0; c < codigos.length; c++) if (String(e.message).indexOf(codigos[c]) >= 0) return null;
    throw e;
  }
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
if (!servicos || servicos.length === 0) throw new Error("o profissional nao tem servico");

// DEC-375: com a obrigatoriedade ligada o app pede o codigo; desligada, inicia direto.
var recursos = pedir("GET", "/features/me", null, tokenProf);
output.CODIGO_LIGADO = recursos && recursos.enabled && recursos.enabled.indexOf("codigo_de_inicio") >= 0 ? "1" : "0";

var qtd = parseInt(QTD, 10);
var peloAndre = typeof PELO_ANDRE === "undefined" ? "" : String(PELO_ANDRE);
for (var i = 1; i <= qtd; i++) {
  var nome = "Cliente" + i + "x" + TAG;
  var email = "client_" + TAG + "_" + i + "@teste.com";
  pedirSeNaoHouver("POST", "/auth/register", { email: email, password: SENHA }, null, ["EMAIL_NOT_AVAILABLE"]);
  var token = entrar(email);
  pedir("PATCH", "/profile/general-infos", { first_name: nome }, token);
  output["CLIENTE" + i] = nome;
  if (i === qtd && peloAndre === "1") break;
  informarCpf(token);
  var atendimento = pedirSeNaoHouver("POST", "/attendances", {
    professionalId: prof.id,
    establishmentId: prof.establishment_id,
    serviceItemIds: [servicos[0].id],
    scheduledTime: new Date().toISOString()
  }, token, ["CLIENT_ALREADY_IN_QUEUE"]);
  // codigo-de-inicio (DEC-303/368): o papel do app do cliente, que pede o codigo ao entrar na
  // fila. ERRADO e outro numero de 3 digitos. Etapa repetida (ja na fila): vazios, e o fluxo
  // segue pelo "Iniciar sem codigo".
  var codigo = atendimento && atendimento.id ? pedir("GET", "/attendances/" + atendimento.id + "/start-code", null, token).code : "";
  output["CODIGO" + i] = codigo;
  output["ERRADO" + i] = codigo ? ("00" + ((parseInt(codigo, 10) + 1) % 1000)).slice(-3) : "";
}

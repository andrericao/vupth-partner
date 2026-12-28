// abrir-loja-em-dia-fechado (DEC-473, 476, 587): fecha SO o dia de hoje da loja, ou devolve o dia a semana.
// A semana da loja nao muda. Hoje e o de Brasilia (UTC-3).
//
// Entradas (env do runScript): API, EMAIL_DONO, EMAIL_PROF, SENHA, ACAO ("fechar" | "comecar" | "devolver") e, opcional,
// FORA ("sim", com "fechar": o profissional vai antes para Fora), CLIENTE (com "fechar": um cliente com esse nome pede atendimento para hoje) e ACEITO ("sim": o profissional ja aceita
// pela API; aceitar nao abre a loja, entao ele segue Fora com o cliente na fila).

function chamar(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  return http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : (metodo === "GET" || metodo === "DELETE" ? undefined : "{}") });
}

function pedir(metodo, url, corpo, token) {
  var r = chamar(metodo, url, corpo, token);
  if (r.status >= 300) throw new Error("dia_fechado: " + metodo + " " + url + " -> " + r.status + " " + r.body);
  return r.body ? json(r.body) : null;
}

function entrar(email) {
  return pedir("POST", "/auth/login", { email: email, password: SENHA }).tokens.access_token;
}

var hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
var tokenDono = entrar(EMAIL_DONO);
var tokenProf = entrar(EMAIL_PROF);
var prof = pedir("GET", "/professional/me", null, tokenProf);
var diaDaLoja = "/establishment/" + prof.establishment_id + "/hours/dates/" + hoje;

if (ACAO === "devolver") {
  pedir("DELETE", diaDaLoja, null, tokenDono);
  pedir("DELETE", "/professional/me/hours/dates/" + hoje, null, tokenProf);
} else if (ACAO === "comecar") {
  // O profissional comeca; quem abre a loja e o servidor, no horario que o dono definiu (DEC-487).
  pedir("PATCH", "/professional/me/status", { status: "WORKING" }, tokenProf);
  var dia = pedir("GET", "/establishment/" + prof.establishment_id + "/hours/today", null, tokenDono);
  if (dia.open_status !== "OPEN") throw new Error("dia_fechado: o profissional comecou e a loja nao abriu: " + JSON.stringify(dia));
} else {
  if (typeof FORA !== "undefined" && FORA === "sim") pedir("PATCH", "/professional/me/status", { status: "OFF" }, tokenProf);
  pedir("PUT", diaDaLoja, { closed: true }, tokenDono);
  // Prova no servidor: sem isto, uma falha na tela nao diria de quem e o erro.
  if (pedir("GET", "/professional/me/hours/today", null, tokenProf).closed_today !== true) {
    throw new Error("dia_fechado: a loja fechou hoje, mas o servidor nao diz closed_today");
  }
  if (typeof CLIENTE !== "undefined" && CLIENTE) {
    var email = "client_" + String(Date.now()).slice(-9) + "_dia@teste.com";
    pedir("POST", "/auth/register", { email: email, password: SENHA });
    var token = entrar(email);
    pedir("PATCH", "/profile/general-infos", { first_name: CLIENTE }, token);
    chamar("PUT", "/clients/me/cpf", { cpf: "52998224725" }, token);
    var servicos = pedir("GET", "/professional/" + prof.id + "/service-items", null, tokenProf);
    var pedido = pedir("POST", "/attendances/cut-requests", {
      professionalId: prof.id, establishmentId: prof.establishment_id, serviceItemIds: [servicos[0].id]
    }, token);
    if (typeof ACEITO !== "undefined" && ACEITO === "sim") pedir("PATCH", "/attendances/cut-requests/" + pedido.id + "/accept", null, tokenProf);
  }
}

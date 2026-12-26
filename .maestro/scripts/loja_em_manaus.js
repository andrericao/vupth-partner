// fuso-da-loja (DEC-519 e 575): poe a loja da etapa em Manaus pelo endereco, e confere que o fuso foi junto.
// Entradas: API, EMAIL_DONO, SENHA.
function pedir(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  var r = http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : undefined });
  if (r.status >= 300) throw new Error(metodo + " " + url + " -> " + r.status + " " + r.body);
  return r.body ? json(r.body) : null;
}

var token = pedir("POST", "/auth/login", { email: EMAIL_DONO, password: SENHA }).tokens.access_token;
var loja = pedir("GET", "/establishment/mine", null, token)[0];
var horario = "/establishment/" + loja.id + "/hours";
// Etapa repetida: a loja ja esta la, e um segundo endereco nao faz falta.
if (pedir("GET", horario, null, token).time_zone !== "America/Manaus") {
  pedir("POST", "/establishments/" + loja.id + "/addresses", {
    street: "Avenida Eduardo Ribeiro", number: "100", neighborhood: "Centro", city: "Manaus", state: "AM", zipCode: "69010001"
  }, token);
}
var fuso = pedir("GET", horario, null, token).time_zone;
if (fuso !== "America/Manaus") throw new Error("a loja mudou para Manaus e o fuso ficou " + fuso + " (DEC-575)");
console.log("fuso da loja: " + fuso);

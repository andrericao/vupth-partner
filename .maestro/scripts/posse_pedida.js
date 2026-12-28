// passar-a-posse (DEC-592): o dono D pede ao herdeiro, pela API, para ficar com a loja. O pedido pela tela
// e da etapa 13; a 13b comeca com ele feito.
// Entradas: API, SENHA, EMAIL_DONO_D, LOJA_D, HERDEIRO

function pedir(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  var r = http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : undefined });
  if (r.status >= 300) throw new Error("posse_pedida: " + metodo + " " + url + " -> " + r.status + " " + r.body);
  return r.body ? json(r.body) : null;
}

var token = pedir("POST", "/auth/login", { email: EMAIL_DONO_D, password: SENHA }).tokens.access_token;
var loja = pedir("GET", "/establishment/mine", null, token).filter(function (l) { return l.name === LOJA_D; })[0];
if (!loja) throw new Error("posse_pedida: o dono nao tem a loja " + LOJA_D);
var equipe = pedir("GET", "/establishment/id/" + loja.id + "/professionals-with-queue", null, token).professionals;
var herdeiro = equipe.filter(function (p) { return p.name === HERDEIRO; })[0];
if (!herdeiro) throw new Error("posse_pedida: " + HERDEIRO + " nao esta na equipe");
pedir("POST", "/establishment/" + loja.id + "/ownership-transfer", { professionalId: herdeiro.id }, token);

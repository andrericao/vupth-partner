// passar-a-posse (DEC-592): depois do aceite, a loja e so do herdeiro. O antigo dono nao a ve mais.
// Entradas: API, SENHA, EMAIL_DONO_D, EMAIL_HERDEIRO, LOJA_D

function pedir(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  return http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : undefined });
}

function temALoja(email) {
  var login = pedir("POST", "/auth/login", { email: email, password: SENHA });
  if (login.status >= 300) throw new Error("posse_passou: login -> " + login.status + " " + login.body);
  var r = pedir("GET", "/establishment/mine", null, json(login.body).tokens.access_token);
  // Sem loja nenhuma ele pode deixar de ser dono: 403 ou 404 tambem dizem que nao a tem.
  if (r.status === 403 || r.status === 404) return false;
  if (r.status >= 300) throw new Error("posse_passou: mine -> " + r.status + " " + r.body);
  return json(r.body).some(function (l) { return l.name === LOJA_D; });
}

if (!temALoja(EMAIL_HERDEIRO)) throw new Error("posse_passou: o herdeiro nao ficou com a loja " + LOJA_D);
if (temALoja(EMAIL_DONO_D)) throw new Error("posse_passou: o antigo dono ainda tem a loja " + LOJA_D);

// qr-do-pix-no-profissional (DEC-525): a conta de teste nasce sem chave Pix, e sem ela o Finalizar mostra
// so a pergunta. Cadastra a chave pela API, como a tela Perfil > Chave Pix (essa e a 07b).
// Entradas (env do runScript): API, EMAIL_PROF, SENHA, TAG. Saida: output.CHAVE_PIX
function pedir(metodo, url, corpo, token) {
  var headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  var r = http.request(API + url, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : undefined });
  if (r.status >= 300) throw new Error(metodo + " " + url + " -> " + r.status + " " + r.body);
  return r.body ? json(r.body) : null;
}

var token = pedir("POST", "/auth/login", { email: EMAIL_PROF, password: SENHA }).tokens.access_token;
output.CHAVE_PIX = "pix_m" + TAG + "@teste.com";
pedir("PUT", "/professional/me/pix", { key_type: "EMAIL", key: output.CHAVE_PIX, holder_name: "Prof" + TAG }, token);

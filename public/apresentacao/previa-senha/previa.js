// previa-sair-de-todos-os-aparelhos (André, DEC-430): só visual. Nada é lido dos campos nem enviado.
// Só no domínio de dev e no PC: fora deles, volta ao início do site.
(function () {
  const host = location.hostname;
  if (["dev.vupth-partner.pages.dev", "localhost", "127.0.0.1"].indexOf(host) < 0) {
    location.replace("/");
    return;
  }

  const $ = function (id) { return document.getElementById(id); };
  const raiz = document.documentElement;

  function tema(nome) {
    raiz.dataset.tema = nome;
    $("trocar-tema").textContent = nome === "escuro" ? "Tema claro" : "Tema escuro";
  }
  const AVISOS = { email: "E-mail alterado", senha: "Senha alterada" };
  let emEdicao = null;

  // Como no app: um campo aberto por vez.
  function editar(id) {
    emEdicao = id;
    document.querySelectorAll(".cartao").forEach(function (c) {
      const aberto = c.id === id;
      c.querySelector(".fechado").hidden = aberto;
      c.querySelector("form").hidden = !aberto;
      if (!aberto) c.querySelector("form").reset();
    });
  }
  function concluir(texto) {
    $("modal-aparelhos").close();
    $("titulo-aviso").textContent = AVISOS[emEdicao];
    $("texto-aviso").textContent = texto;
    editar(null);
    $("aviso").showModal();
  }

  tema(matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro");
  $("trocar-tema").onclick = function () { tema(raiz.dataset.tema === "escuro" ? "claro" : "escuro"); };
  document.querySelectorAll(".cartao").forEach(function (c) {
    c.querySelector(".abrir").onclick = function () { editar(c.id); };
    c.querySelector(".cancelar").onclick = function () { editar(null); };
    c.querySelector("form").onsubmit = function (e) {
      e.preventDefault();
      $("modal-aparelhos").showModal();
    };
  });
  $("sair-de-todos").onclick = function () { concluir("Os outros aparelhos saíram da conta."); };
  $("manter-os-outros").onclick = function () { concluir("Os outros aparelhos continuam conectados."); };
  $("ok").onclick = function () { $("aviso").close(); };
})();

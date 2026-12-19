// previa-sair-de-todos-os-aparelhos (André, 19/12): só visual. Nada é lido dos campos nem enviado.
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
  function editar(aberto) {
    $("fechado").hidden = aberto;
    $("formulario").hidden = !aberto;
    if (!aberto) $("formulario").reset();
  }
  function concluir(texto) {
    $("modal-aparelhos").close();
    editar(false);
    $("texto-aviso").textContent = texto;
    $("aviso").showModal();
  }

  tema(matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro");
  $("trocar-tema").onclick = function () { tema(raiz.dataset.tema === "escuro" ? "claro" : "escuro"); };
  $("alterar").onclick = function () { editar(true); };
  $("cancelar").onclick = function () { editar(false); };
  $("formulario").onsubmit = function (e) {
    e.preventDefault();
    $("modal-aparelhos").showModal();
  };
  $("sair-de-todos").onclick = function () { concluir("Você saiu dos outros aparelhos."); };
  $("manter-os-outros").onclick = function () { concluir("Os outros aparelhos continuam conectados."); };
  $("ok").onclick = function () { $("aviso").close(); };
})();

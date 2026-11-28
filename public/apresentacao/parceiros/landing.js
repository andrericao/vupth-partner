// Landing dos parceiros (landing-page, 28/11). Endereco: https://apresentacao.vupth.com/parceiros
// (DEC-260): um host que nenhum app captura — a apresentacao abre so no navegador (DEC-257).
// O arquivo mora aqui (public/apresentacao/parceiros) e uma Pages Function do Client busca este
// caminho em parceiro.vupth.com. Por isso arquivos da pagina sao relativos e links para o app, absolutos. JS pequeno, sem biblioteca e sem cookie.
// O que muda sem mexer no HTML fica aqui em cima.
(function () {
  "use strict";

  const CONFIG = {
    // Link do Google Play (com.vupth.partner). Ainda nao e publico: ate la, o /baixar
    // do parceiro entrega o APK mais novo (public/_redirects).
    linkDoApp: "https://parceiro.vupth.com/baixar",
    // O app no navegador (DEC-256/257).
    linkDoWeb: "https://parceiro.vupth.com",
    // A landing do cliente (DEC-257).
    linkDoCliente: "https://apresentacao.vupth.com/clientes",
    // Card "Dia fraco? Faça uma promoção": hoje o profissional so ativa as campanhas da
    // Vupth. Fica "Em breve" ate o Andre decidir se o card fica assim ou sai.
    promocaoPropria: false,
    // Cloudflare Web Analytics: o token do beacon (vazio = sem analytics). Sem cookie.
    tokenDoAnalytics: "",
  };

  // ?origem=cartao-v2: so letras, numeros, - e _ (ate 40); o resto vira "direto".
  function lerOrigem(busca) {
    const m = /[?&]origem=([^&#]*)/.exec(busca || "");
    let bruta = "";
    try {
      bruta = m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
    } catch {
      bruta = ""; // %-codigo quebrado (ex.: cartao mal impresso): conta como direto
    }
    return /^[\w-]{1,40}$/.test(bruta) ? bruta : "direto";
  }

  // Os eventos ficam numa fila (window.vupthEventos) e vao ao analytics quando houver.
  function registrar(nome, dados) {
    const evento = { nome: nome, dados: dados || {}, quando: Date.now() };
    (window.vupthEventos = window.vupthEventos || []).push(evento);
    if (window.zaraz && typeof window.zaraz.track === "function") window.zaraz.track(nome, evento.dados);
  }

  function ehIphone(ua) {
    return /iPhone|iPad|iPod/i.test(ua || "");
  }

  function ligarAnalytics(token) {
    if (!token) return;
    const s = document.createElement("script");
    s.defer = true;
    s.src = "https://static.cloudflareinsights.com/beacon.min.js";
    s.setAttribute("data-cf-beacon", JSON.stringify({ token: token, spa: false }));
    document.head.appendChild(s);
  }

  function iniciar() {
    const origem = lerOrigem(window.location.search);
    const iphone = ehIphone(navigator.userAgent);

    document.querySelectorAll("[data-baixar]").forEach(function (a) {
      a.href = CONFIG.linkDoApp;
      a.addEventListener("click", function () {
        registrar("baixar_android", { origem: origem, onde: a.getAttribute("data-onde") });
      });
    });
    document.querySelectorAll("[data-web]").forEach(function (a) {
      a.href = CONFIG.linkDoWeb;
      a.addEventListener("click", function () {
        registrar("usar_no_navegador", { origem: origem, onde: a.getAttribute("data-onde") });
      });
    });
    document.querySelectorAll('[data-link="cliente"]').forEach(function (a) {
      a.href = CONFIG.linkDoCliente;
    });
    // iPhone (DEC-256): selo "App Store — em breve" e "Usar no navegador" em destaque.
    if (iphone) {
      document.body.classList.add("iphone");
      document.querySelectorAll(".selo-app-store").forEach(function (p) {
        p.hidden = false;
      });
    }
    if (!CONFIG.promocaoPropria) {
      document.querySelectorAll('[data-card="promocao"] .em-breve').forEach(function (p) {
        p.hidden = false;
      });
    }

    ligarAnalytics(CONFIG.tokenDoAnalytics);
    registrar("visita", { origem: origem, iphone: iphone });
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { CONFIG: CONFIG, lerOrigem: lerOrigem, ehIphone: ehIphone, registrar: registrar, iniciar: iniciar };
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }
})();

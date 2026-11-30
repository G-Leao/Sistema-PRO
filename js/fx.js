/* ============================================================
   FX — efeitos visuais (contagem de números, brilho no mouse,
   ripple, escalonamento). Não depende da lógica do app.
   ============================================================ */
(function () {
  "use strict";
  var reduz = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Escalonamento: índice de entrada de cada card dentro da tela */
  function escalonar(tela) {
    if (!tela) return;
    var itens = tela.querySelectorAll(".card, .row-card, .grid-cards > *");
    for (var i = 0; i < itens.length; i++) itens[i].style.setProperty("--i", Math.min(i, 14));
  }
  var telas = document.querySelectorAll(".tela");
  for (var t = 0; t < telas.length; t++) {
    escalonar(telas[t]);
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { if (m.target.classList.contains("ativa")) escalonar(m.target); });
    }).observe(telas[t], { attributes: true, attributeFilter: ["class"] });
  }

  /* Brilho que segue o mouse nos cards */
  document.addEventListener("pointermove", function (e) {
    var c = e.target.closest && e.target.closest(".card");
    if (!c) return;
    var r = c.getBoundingClientRect();
    c.style.setProperty("--mx", e.clientX - r.left + "px");
    c.style.setProperty("--my", e.clientY - r.top + "px");
  }, { passive: true });

  /* Ripple nos botões */
  document.addEventListener("pointerdown", function (e) {
    var b = e.target.closest && e.target.closest(".btn");
    if (!b || reduz) return;
    var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
    var s = document.createElement("span");
    s.className = "ripple";
    s.style.cssText = "width:" + d + "px;height:" + d + "px;left:" + (e.clientX - r.left - d / 2) + "px;top:" + (e.clientY - r.top - d / 2) + "px";
    b.appendChild(s);
    setTimeout(function () { s.remove(); }, 650);
  });

  /* Contagem animada dos KPIs: "R$ 1.234,56" -> anima 0 -> valor */
  var ocupado = new WeakSet();
  function animar(el) {
    var txt = el.textContent;
    var m = txt.match(/-?\d[\d.]*(?:,\d+)?/);
    if (!m || reduz) return;
    var alvo = parseFloat(m[0].replace(/\./g, "").replace(",", "."));
    if (!isFinite(alvo) || alvo === 0) return;
    var dec = (m[0].split(",")[1] || "").length;
    var ini = performance.now(), dur = 1100;
    ocupado.add(el);
    el.classList.add("contando");
    (function passo(agora) {
      var p = Math.min(1, (agora - ini) / dur), e = 1 - Math.pow(1 - p, 4);
      var v = (alvo * e).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
      el.textContent = txt.replace(m[0], v);
      if (p < 1) requestAnimationFrame(passo);
      else { el.textContent = txt; ocupado.delete(el); el.classList.remove("contando"); }
    })(ini);
  }
  var kpis = document.querySelectorAll(".kpi-valor");
  for (var k = 0; k < kpis.length; k++) {
    new MutationObserver(function (ms) {
      var el = ms[0].target.nodeType === 1 ? ms[0].target : ms[0].target.parentElement;
      if (el && !ocupado.has(el)) animar(el);
    }).observe(kpis[k], { childList: true, characterData: true, subtree: true });
  }
})();

/* Aplica o tema salvo antes da primeira pintura. Arquivo externo para
   permitir Content-Security-Policy sem script inline. */
(function () {
  var t = "dark";
  try {
    var s = localStorage.getItem("pro_tema");
    if (s === "light" || s === "dark") t = s;
    else if (window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches) t = "light";
  } catch (e) {}
  document.documentElement.setAttribute("data-theme", t);
})();

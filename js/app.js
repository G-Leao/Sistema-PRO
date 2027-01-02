/* ============================================================
   APP — ponto de entrada, navegação e atualização global
   ============================================================ */

const titulos = {
  dashboard: ["Dashboard", "Visão geral do negócio"],
  vendas: ["Vendas", "Registre uma nova venda"],
  historico: ["Histórico", "Todas as vendas registradas"],
  produtos: ["Produtos", "Catálogo, preços e estoque"],
  vendedores: ["Vendedores", "Equipe, metas e desempenho"],
};

function trocarTela(id) {
  if (!titulos[id]) return;
  document.querySelectorAll(".tela").forEach((t) => t.classList.remove("ativa"));
  document.getElementById(id).classList.add("ativa");
  document.querySelectorAll(".nav-item").forEach((b) => {
    const ativo = b.dataset.tela === id;
    b.classList.toggle("ativo", ativo);
    if (ativo) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  document.getElementById("tituloTela").textContent = titulos[id][0];
  atualizarFolha(id);
  document.getElementById("subTitulo").textContent = titulos[id][1];
  document.title = `${titulos[id][0]} · Pro Vendas`;
  fecharMenu();
  window.scrollTo({ top: 0 });
  if (id === "dashboard") {
    atualizarDashboard();
    atualizarGraficos();
  }
  if (id === "historico") atualizarHistorico();
}

function abrirMenu() {
  document.getElementById("sidebar").classList.add("aberta");
  document.getElementById("backdrop").classList.add("ativo");
}

function fecharMenu() {
  document.getElementById("sidebar").classList.remove("aberta");
  document.getElementById("backdrop").classList.remove("ativo");
}

registrarAcoes({
  trocarTela: (ds) => trocarTela(ds.arg),
  abrirMenu,
  fecharMenu,
});

/* Atalhos de teclado: N nova venda, / buscar, 1–5 trocar de tela.
   A regra (quando NÃO disparar) vive em Utils.atalhoAcao. */
document.addEventListener("keydown", (ev) => {
  const alvo = ev.target;
  const editando =
    alvo &&
    (alvo.tagName === "INPUT" || alvo.tagName === "SELECT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable);
  const acao = Utils.atalhoAcao(ev.key, {
    editando,
    modalAberto: !!document.querySelector(".modal-overlay.activo"),
    comModificador: ev.ctrlKey || ev.metaKey || ev.altKey,
  });
  if (!acao) return;
  ev.preventDefault();
  if (acao === "nova-venda") {
    trocarTela("vendas");
    const campo = document.getElementById("nueva_producto");
    if (campo) campo.focus();
  } else if (acao === "buscar") {
    const atual = document.querySelector(".tela.ativa");
    const busca =
      atual && atual.id === "produtos"
        ? document.getElementById("buscaProducto")
        : document.getElementById("hisBusca");
    if (!atual || (atual.id !== "produtos" && atual.id !== "historico")) trocarTela("historico");
    if (busca) {
      busca.focus();
      busca.select();
    }
  } else if (acao.startsWith("tela:")) {
    trocarTela(acao.slice(5));
  }
});

function atualizarSelectsGlobales() {
  rellenarSelectsVenta("nueva");
  rellenarSelectsVenta("edit");
  rellenarFiltrosHistorico();
  rellenarDatalistCategorias();
}

function atualizarTudo() {
  atualizarFitaCaixa();
  atualizarAvisoBackup();
  atualizarAvisoDemo();
  atualizarSelectsGlobales();
  atualizarDashboard();
  atualizarProductos();
  atualizarVendedores();
  atualizarListaReciente();
  atualizarHistorico();
  if (document.getElementById("dashboard").classList.contains("ativa")) atualizarGraficos();
}

function esconderLoader() {
  const l = document.getElementById("loader");
  if (!l || l.dataset.fim) return;
  l.dataset.fim = "1";
  l.classList.add("saindo");
  setTimeout(() => { l.style.display = "none"; }, 600);
}

/* Failsafe: nada pode deixar o loader preso para sempre */
setTimeout(esconderLoader, 6000);
window.addEventListener("error", () => setTimeout(esconderLoader, 300));
window.addEventListener("unhandledrejection", () => setTimeout(esconderLoader, 300));

async function iniciarApp() {
  aplicarTema(temaAtual());
  document.getElementById("formVentaNueva").innerHTML = camposVentaHtml("nueva");
  document.getElementById("resumoVentaNueva").innerHTML = resumoVendaHtml("nueva");
  document.getElementById("camposVentaModal").innerHTML = camposVentaHtml("edit");
  document.getElementById("resumoVentaEdit").innerHTML = resumoVendaHtml("edit");

  try {
    await State.init();
  } catch (e) {
    console.error(e);
    toast("Não foi possível carregar os dados salvos.", "error");
  }
  Store.avisos.splice(0).forEach((a) => toast(a, "error"));
  if (!Store.armazenamentoDisponivel()) {
    document.getElementById("storageNote").textContent = "Armazenamento indisponível: os dados não serão salvos";
    toast("O navegador bloqueou o armazenamento local. Os dados não serão salvos.", "error");
  }

  try {
    atualizarSelectsGlobales();
    limpiarFormularioVenta("nueva");
    atualizarTudo();
  } catch (e) {
    console.error(e);
    toast("Erro ao montar a tela. Veja o console.", "error");
  } finally {
    esconderLoader();
  }

  /* Alterações feitas em outra aba: recarrega para não sobrescrever dados */
  Store.escutarAlteracoesExternas(async () => {
    await State.recarregar();
    atualizarTudo();
  });
}

window.addEventListener("resize", () => {
  if (window.innerWidth > 900) fecharMenu();
});

iniciarApp().catch((e) => { console.error(e); esconderLoader(); });

/* ===== Folha da caderneta =====
   Cada tela é uma página: número e data escritos "à mão" no
   cabeçalho, como quem abre a caderneta no balcão. */
const _paginas = { dashboard: 1, vendas: 2, historico: 3, produtos: 4, vendedores: 5 };
function atualizarFolha(id) {
  const el = document.getElementById("folhaData");
  if (!el) return;
  const data = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  el.textContent = `p. ${_paginas[id] || 1} · ${data}`;
}

/* ===== Fita do caixa =====
   Cupom de máquina registradora na sidebar: o fechamento de
   hoje sempre à vista, com serrilhado e código de barras. */
function atualizarFitaCaixa() {
  const el = document.getElementById("fitaCaixa");
  if (!el || typeof State === "undefined") return;
  const hoje = Utils.claveDia(Utils.ahora());
  const doDia = State.ventas.filter((v) => v.estado === "valida" && Utils.claveDia(v.fecha) === hoje);
  const total = doDia.reduce((s, v) => s + v.valorFinal, 0);
  el.innerHTML =
    `<span class="fita-titulo">Caixa de hoje</span>` +
    `<span class="fita-linha"><span>${doDia.length} ${doDia.length === 1 ? "venda" : "vendas"}</span><strong>${Utils.esc(Utils.moneda(total))}</strong></span>` +
    `<span class="fita-barras" aria-hidden="true"></span>`;
}

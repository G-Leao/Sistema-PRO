/* ============================================================
   TELA VENDEDORES — equipe, ranking, metas e comissões
   ============================================================ */

let _editandoVendedorId = null;

function _barraMeta(pct, rotulo) {
  const v = Math.min(100, Math.max(0, pct));
  return `<div class="barra" role="progressbar" aria-label="${Utils.esc(rotulo)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v)}"><div style="width:${v}%"></div></div>`;
}

function atualizarVendedores() {
  const lista = document.getElementById("listaVendedores");
  const painel = document.getElementById("perfPanel");
  if (!lista) return;

  const ranking = ServicioMetricas.rankingEquipe();
  atualizarComissoes();
  atualizarArquivados();

  if (!ranking.length) {
    painel.innerHTML = "";
    lista.innerHTML = estadoVacio("vendedores", "Nenhum vendedor ativo", "Cadastre o primeiro vendedor ou explore com dados de demonstração. Vendedores arquivados continuam no histórico e podem ser restaurados abaixo.", [
      { rotulo: "Cadastrar primeiro vendedor", acao: "abrirModalVendedor", primario: true },
      { rotulo: "Carregar demo", acao: "carregarDemo" },
    ]);
    return;
  }

  /* Pódio: top 3 por faturamento */
  painel.innerHTML = ranking
    .slice(0, 3)
    .map(
      (r, i) => `
      <div class="card podio-card podio-${i + 1}">
        <div class="podio-pos">${icone("trophy")}<span>${i + 1}º lugar</span></div>
        <div class="podio-id">${avatarHtml(r.vendedor.nombre, r.vendedor.foto, "avatar avatar-lg")}
          <div><div class="nome-linha">${Utils.esc(r.vendedor.nombre)}</div><div class="sub-linha">${Utils.esc(r.vendedor.cargo || "Vendedor")}</div></div></div>
        <div class="podio-valor">${Utils.moneda(r.total)}</div>
        <div class="sub-linha">${r.num} venda(s) · comissão ${Utils.moneda(r.comision)}</div>
      </div>`,
    )
    .join("");

  lista.innerHTML = ranking
    .map((r, i) => {
      const v = r.vendedor;
      const meta =
        r.meta > 0
          ? `${_barraMeta(r.pctMeta, "Atingimento da meta mensal")}<div class="meta-linha"><span>Meta do mês: ${Utils.moneda(r.actualMes)} de ${Utils.moneda(r.meta)}</span><strong>${Utils.percentual(r.pctReal)}</strong></div>`
          : '<div class="meta-linha muted">Sem meta mensal definida</div>';
      return `
      <article class="card vend-card">
        <header class="vend-head">
          <span class="pos pos-${i < 3 ? i + 1 : "n"}">${i + 1}</span>
          ${avatarHtml(v.nombre, v.foto, "avatar avatar-lg")}
          <div class="vend-id">
            <div class="nome-linha">${Utils.esc(v.nombre)} ${r.meta > 0 && r.pctReal >= 100 ? '<span class="badge badge-ok">Meta atingida</span>' : ""}</div>
            <div class="sub-linha">${Utils.esc(v.cargo || "Vendedor")} · Comissão ${Utils.percentual(r.comisionPct, 1)}</div>
          </div>
          <div class="row-actions">
            <button type="button" class="btn btn-sm btn-icon" title="Editar vendedor" aria-label="Editar vendedor" data-acao="abrirModalVendedor" data-id="${Utils.esc(v.id)}">${icone("edit")}</button>
            <button type="button" class="btn btn-sm btn-icon btn-danger-ghost" title="Arquivar vendedor" aria-label="Arquivar vendedor" data-acao="arquivarVendedor" data-id="${Utils.esc(v.id)}">${icone("archive")}</button>
          </div>
        </header>
        <dl class="vend-kpis">
          <div><dt>Faturamento</dt><dd>${Utils.moneda(r.total)}</dd></div>
          <div><dt>Vendas</dt><dd>${Utils.numero(r.num)}</dd></div>
          <div><dt>Ticket médio</dt><dd>${Utils.moneda(r.ticket)}</dd></div>
          <div><dt>Comissão acumulada</dt><dd>${Utils.moneda(r.comision)}</dd></div>
          <div><dt>Meta mensal</dt><dd>${r.meta > 0 ? Utils.moneda(r.meta) : "—"}</dd></div>
        </dl>
        ${meta}
      </article>`;
    })
    .join("");
}


/* ===== Comissões por período ===== */
function _isoDia(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function _periodoComissao(tipo) {
  const hoje = new Date();
  if (tipo === "mes-anterior") {
    const ini = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
    const fim = new Date(hoje.getFullYear(), hoje.getMonth(), 0);
    return [_isoDia(ini), _isoDia(fim)];
  }
  if (tipo === "ultimos-30") {
    return [_isoDia(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 29)), _isoDia(hoje)];
  }
  if (tipo === "tudo") return ["", ""];
  /* mês atual (padrão) */
  return [_isoDia(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), _isoDia(hoje)];
}

function atualizarComissoes() {
  const painel = document.getElementById("comissoesPanel");
  if (!painel) return;
  const sel = document.getElementById("comPeriodo");
  const desdeEl = document.getElementById("comDesde");
  const hastaEl = document.getElementById("comHasta");
  if (sel && desdeEl && hastaEl && !desdeEl.value && !hastaEl.value && sel.value !== "tudo") {
    const [ini, fim] = _periodoComissao(sel.value || "mes-atual");
    desdeEl.value = ini;
    hastaEl.value = fim;
  }
  const rel = ServicioMetricas.comissoesPorPeriodo(
    desdeEl && desdeEl.value ? desdeEl.value : null,
    hastaEl && hastaEl.value ? hastaEl.value : null,
  );
  if (!rel.linhas.length) {
    painel.innerHTML = '<p class="muted">Nenhum vendedor para calcular comissões.</p>';
    return;
  }
  const linhas = rel.linhas
    .map(
      (l) => `
      <tr class="${l.arquivado ? "fila-inativa" : ""}">
        <td data-label="Vendedor" class="td-principal">${Utils.esc(l.vendedor.nombre)}${l.arquivado ? ' <span class="badge badge-soft">Arquivado</span>' : ""}</td>
        <td data-label="Vendas" class="num">${Utils.numero(l.num)}</td>
        <td data-label="Faturamento" class="num">${Utils.moneda(l.total)}</td>
        <td data-label="Taxa" class="num">${Utils.percentual(l.comisionPct, 1)}</td>
        <td data-label="Comissão" class="num td-valor">${Utils.moneda(l.comision)}</td>
      </tr>`,
    )
    .join("");
  painel.innerHTML = `
    <div class="tabela-scroll">
      <table class="tabela tabela-stack">
        <thead><tr>
          <th scope="col">Vendedor</th><th scope="col" class="num">Vendas</th>
          <th scope="col" class="num">Faturamento no período</th><th scope="col" class="num">Taxa</th>
          <th scope="col" class="num">Comissão acumulada</th>
        </tr></thead>
        <tbody>${linhas}</tbody>
        <tfoot><tr>
          <td data-label="Total" class="td-principal">Total (${Utils.numero(rel.numVendas)} venda(s) válida(s))</td>
          <td></td>
          <td data-label="Faturamento" class="num">${Utils.moneda(rel.totalVendido)}</td>
          <td></td>
          <td data-label="Comissão total" class="num td-valor">${Utils.moneda(rel.totalComissao)}</td>
        </tr></tfoot>
      </table>
    </div>
    <p class="hint">Só vendas válidas contam. Vendedor arquivado aparece quando vendeu no período, para fechar o pagamento da comissão.</p>`;
}

/* ===== Vendedores arquivados (soft delete) ===== */
function atualizarArquivados() {
  const el = document.getElementById("listaArquivados");
  if (!el) return;
  const arquivados = State.vendedores.filter((v) => v.arquivado === true);
  if (!arquivados.length) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML = `
    <h3 class="arquivados-titulo">Arquivados</h3>
    <p class="hint">Fora da equipe ativa e das novas vendas, mas com todo o histórico preservado.</p>
    ${arquivados
      .map((v) => {
        const n = State.ventas.filter((venda) => venda.vendedorId === v.id).length;
        return `
        <div class="row-card">
          <div class="row-main">
            <div class="row-title">${Utils.esc(v.nombre)} <span class="badge badge-soft">Arquivado</span></div>
            <div class="row-sub">${Utils.esc(v.cargo || "Vendedor")} · ${n} venda(s) no histórico</div>
          </div>
          <button type="button" class="btn btn-sm" data-acao="desarquivarVendedor" data-id="${Utils.esc(v.id)}">${icone("undo")}Restaurar</button>
        </div>`;
      })
      .join("")}`;
}

registrarAcoes({
  abrirModalVendedor: (ds) => {
    _editandoVendedorId = ds.id || null;
    const v = _editandoVendedorId ? ServicioVendedores.obtener(_editandoVendedorId) : null;
    document.getElementById("modalVendedorTitulo").textContent = v ? "Editar vendedor" : "Novo vendedor";
    document.getElementById("erroVendedor").textContent = "";
    const set = (campo, valor) => {
      document.getElementById(`vend${campo}`).value = valor === undefined || valor === null ? "" : String(valor);
    };
    set("Nombre", v ? v.nombre : "");
    set("Foto", v ? v.foto : "");
    set("Cargo", v ? v.cargo : "");
    set("Meta", v && v.metaMensual > 0 ? Utils.moedaParaCampo(v.metaMensual) : "");
    set("Comision", v && v.comision > 0 ? Utils.numeroParaCampo(v.comision) : "");
    abrirModal("modalVendedor");
  },

  guardarVendedor: async () => {
    const g = (id) => document.getElementById(id).value;
    const datos = {
      nombre: g("vendNombre"),
      foto: g("vendFoto"),
      cargo: g("vendCargo"),
      metaMensual: g("vendMeta"),
      comision: g("vendComision"),
    };
    const res = _editandoVendedorId
      ? await ServicioVendedores.actualizar(_editandoVendedorId, datos)
      : await ServicioVendedores.crear(datos);
    const erroEl = document.getElementById("erroVendedor");
    if (!res.ok) {
      erroEl.textContent = res.error.message;
      return;
    }
    erroEl.textContent = "";
    _editandoVendedorId = null;
    cerrarModal("modalVendedor");
    atualizarTudo();
    toast(`${res.data.vendedor.nombre} salvo.`, "exito");
  },

  arquivarVendedor: (ds) => {
    const v = ServicioVendedores.obtener(ds.id);
    if (!v) return;
    const id = v.id;
    const n = State.ventas.filter((venda) => venda.vendedorId === id).length;
    confirmarAccion(
      "Arquivar vendedor",
      `"${v.nombre}" sairá da equipe ativa e das novas vendas. ${n === 1 ? "A venda já registrada" : `As ${n} vendas já registradas`}, o faturamento e as comissões serão mantidos no histórico. Você poderá restaurar o vendedor depois.`,
      async () => {
        const res = await ServicioVendedores.arquivar(id);
        if (!res.ok) return toast(res.error.message, "error");
        atualizarTudo();
        toastAcao("Vendedor arquivado. Histórico preservado.", "Desfazer", async () => {
          const r = await ServicioVendedores.desarquivar(id);
          if (!r.ok) return toast(r.error.message, "error");
          atualizarTudo();
          toast("Vendedor restaurado.", "exito");
        });
      },
      "Arquivar",
    );
  },

  desarquivarVendedor: async (ds) => {
    const res = await ServicioVendedores.desarquivar(ds.id);
    if (!res.ok) return toast(res.error.message, "error");
    atualizarTudo();
    toast("Vendedor restaurado para a equipe.", "exito");
  },

  periodoComissaoAlterado: (ds, el) => {
    if (el.value === "personalizado") return atualizarComissoes();
    const [ini, fim] = _periodoComissao(el.value);
    document.getElementById("comDesde").value = ini;
    document.getElementById("comHasta").value = fim;
    atualizarComissoes();
  },

  atualizarComissoes: () => atualizarComissoes(),
});

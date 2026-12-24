/* ============================================================
   SERVIÇO DE PRODUTOS — regras de negócio (independente da UI)
   ============================================================ */

const ServicioProductos = {
  _normalizar(datos) {
    const vazio =
      datos.stock === null || datos.stock === undefined || String(datos.stock).trim() === "";
    return {
      nombre: String(datos.nombre || "").trim(),
      sku: String(datos.sku || "").trim(),
      categoria: String(datos.categoria || "").trim(),
      marca: String(datos.marca || "").trim(),
      precioCosto: Math.max(0, Utils.redondear(Utils.parsearNumero(datos.precioCosto) || 0)),
      precioVenta: Math.max(0, Utils.redondear(Utils.parsearNumero(datos.precioVenta) || 0)),
      /* vazio = sem controle de estoque */
      stock: vazio ? null : Math.max(0, Math.floor(Utils.parsearNumero(datos.stock) || 0)),
      stockMin: Math.max(0, Math.floor(Utils.parsearNumero(datos.stockMin) || 0)),
      activo: datos.activo === undefined ? true : !!datos.activo,
      imagen: String(datos.imagen || "").trim(),
    };
  },

  _validar(p, idExcluido) {
    if (!p.nombre) return "O nome é obrigatório.";
    if (p.nombre.length > LIMITES.nome) return `O nome pode ter no máximo ${LIMITES.nome} caracteres.`;
    if (!(p.precioVenta > 0)) return "O preço de venda deve ser maior que zero.";
    if (p.precioVenta > LIMITES.valorMax || p.precioCosto > LIMITES.valorMax) return "Preço informado é grande demais.";
    if (p.sku.length > LIMITES.texto) return "O SKU é longo demais.";
    if (p.marca.length > LIMITES.texto || p.categoria.length > LIMITES.texto) {
      return `Marca e categoria podem ter no máximo ${LIMITES.texto} caracteres.`;
    }
    if (p.stock !== null && p.stock > LIMITES.estoqueMax) return "Estoque informado é grande demais.";
    if (p.imagen && !Utils.urlSegura(p.imagen)) return "A imagem deve ser um link http(s) válido.";
    if (
      p.sku &&
      State.productos.some(
        (x) =>
          x.id !== (idExcluido || "") &&
          x.arquivado !== true &&
          x.sku &&
          x.sku.trim().toLowerCase() === p.sku.toLowerCase(),
      )
    ) {
      return "Já existe um produto com este SKU.";
    }
    return null;
  },

  async crear(datos) {
    const p = this._normalizar(datos);
    const error = this._validar(p);
    if (error) return Resultado.erro("validacao", error);
    p.id = Utils.id();
    p.arquivado = false;
    p.arquivadoEm = null;
    return State.executar(
      ["productos"],
      () => {
        State.productos.push(p);
        return Resultado.ok({ producto: p });
      },
      { entidade: "produto", acao: "criar", id: p.id },
    );
  },

  async actualizar(id, datos) {
    if (!State.productos.some((x) => x.id === id)) return Resultado.erro("nao_encontrado", "Produto não encontrado.");
    const p = this._normalizar(datos);
    const error = this._validar(p, id);
    if (error) return Resultado.erro("validacao", error);
    return State.executar(
      ["productos", "ventas"],
      () => {
        const idx = State.productos.findIndex((x) => x.id === id);
        const anterior = State.productos[idx];
        State.productos[idx] = { ...anterior, ...p };
        return Resultado.ok({ producto: State.productos[idx] });
      },
      { entidade: "produto", acao: "atualizar", id },
    );
  },

  /* Exclusão lógica: arquivar tira o produto do catálogo e das
     novas vendas, mas NÃO apaga o registro nem as vendas
     históricas (que mantêm nome, valores e estoque já baixado).
     O produto pode ser restaurado a qualquer momento. */
  async arquivar(id) {
    const atual = State.productos.find((x) => x.id === id);
    if (!atual) return Resultado.erro("nao_encontrado", "Produto não encontrado.");
    if (atual.arquivado === true) return Resultado.erro("estado_invalido", "O produto já está arquivado.");
    return State.executar(
      ["productos"],
      () => {
        const produto = State.productos.find((x) => x.id === id);
        produto.arquivado = true;
        produto.arquivadoEm = new Date().toISOString();
        return Resultado.ok({ producto: produto });
      },
      { entidade: "produto", acao: "arquivar", id },
    );
  },

  async desarquivar(id) {
    const atual = State.productos.find((x) => x.id === id);
    if (!atual) return Resultado.erro("nao_encontrado", "Produto não encontrado.");
    if (atual.arquivado !== true) return Resultado.erro("estado_invalido", "O produto não está arquivado.");
    if (
      atual.sku &&
      State.productos.some(
        (x) => x.id !== id && x.arquivado !== true && x.sku && x.sku.trim().toLowerCase() === atual.sku.trim().toLowerCase(),
      )
    ) {
      return Resultado.erro("validacao", "Já existe um produto ativo com este SKU. Altere o SKU antes de restaurar.");
    }
    return State.executar(
      ["productos"],
      () => {
        const produto = State.productos.find((x) => x.id === id);
        produto.arquivado = false;
        produto.arquivadoEm = null;
        return Resultado.ok({ producto: produto });
      },
      { entidade: "produto", acao: "desarquivar", id },
    );
  },

  /* Compatibilidade: "excluir" produto agora arquiva (soft delete) */
  async eliminar(id) {
    return this.arquivar(id);
  },

  /* Desfazer arquivamento: se o produto ainda existe arquivado,
     apenas desarquiva. Se o registro não existe (backup antigo,
     desfazer de versão anterior), reinsere na posição original. */
  async restaurar(produto, indice) {
    if (!produto) return Resultado.erro("estado_invalido", "Produto inválido para restaurar.");
    const existente = State.productos.find((x) => x.id === produto.id);
    if (existente) {
      if (existente.arquivado === true) return this.desarquivar(produto.id);
      return Resultado.erro("estado_invalido", "O produto já está no catálogo.");
    }
    return State.executar(
      ["productos"],
      () => {
        const pos = Math.min(Math.max(0, indice || 0), State.productos.length);
        const copia = Utils.clonar(produto);
        copia.arquivado = false;
        copia.arquivadoEm = null;
        State.productos.splice(pos, 0, copia);
        return Resultado.ok({ producto: State.productos[pos] });
      },
      { entidade: "produto", acao: "restaurar", id: produto.id },
    );
  },

  obtener(id) {
    return State.productos.find((p) => p.id === id);
  },

  /* Margem = venda − custo (pode ser negativa). Sem custo informado, não há margem. */
  margen(p) {
    if (!(p.precioCosto > 0) || !(p.precioVenta > 0)) return { bruto: null, pct: null };
    const bruto = Utils.redondear(p.precioVenta - p.precioCosto);
    return { bruto, pct: Utils.redondear((bruto / p.precioVenta) * 100) };
  },

  estadoStock(p) {
    if (p.stock === null) return { tipo: "nulo", etiqueta: "Sem controle", clase: "badge-soft" };
    if (p.stock <= 0) return { tipo: "sin", etiqueta: "Sem estoque", clase: "badge-peligro" };
    if (p.stockMin > 0 && p.stock <= p.stockMin) return { tipo: "bajo", etiqueta: "Estoque baixo", clase: "badge-aviso" };
    return { tipo: "ok", etiqueta: "Estoque OK", clase: "badge-ok" };
  },

  categorias() {
    const set = new Set();
    State.productos.forEach((p) => {
      if (p.categoria && p.arquivado !== true) set.add(p.categoria);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt"));
  },
};

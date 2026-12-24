/* ============================================================
   SERVIÇO DE VENDEDORES — regras de negócio (independente da UI)
   ============================================================ */

const ServicioVendedores = {
  _normalizar(datos) {
    return {
      nombre: String(datos.nombre || "").trim(),
      foto: String(datos.foto || "").trim(),
      cargo: String(datos.cargo || "").trim(),
      metaMensual: Math.max(0, Utils.redondear(Utils.parsearNumero(datos.metaMensual) || 0)),
      comision: Math.min(100, Math.max(0, Utils.parsearNumero(datos.comision) || 0)),
    };
  },

  _validar(v, idExcluido) {
    if (!v.nombre) return "O nome é obrigatório.";
    if (v.nombre.length > LIMITES.nome) return `O nome pode ter no máximo ${LIMITES.nome} caracteres.`;
    if (v.cargo.length > LIMITES.texto) return `O cargo pode ter no máximo ${LIMITES.texto} caracteres.`;
    if (v.metaMensual > LIMITES.valorMax) return "Meta informada é grande demais.";
    if (v.foto && !Utils.urlSegura(v.foto)) return "A foto deve ser um link http(s) válido.";
    if (
      State.vendedores.some(
        (x) => x.id !== (idExcluido || "") && x.arquivado !== true && x.nombre.trim().toLowerCase() === v.nombre.toLowerCase(),
      )
    ) {
      return "Já existe um vendedor com este nome.";
    }
    return null;
  },

  async crear(datos) {
    const v = this._normalizar(datos);
    const error = this._validar(v);
    if (error) return Resultado.erro("validacao", error);
    v.id = Utils.id();
    v.arquivado = false;
    v.arquivadoEm = null;
    return State.executar(
      ["vendedores"],
      () => {
        State.vendedores.push(v);
        return Resultado.ok({ vendedor: v });
      },
      { entidade: "vendedor", acao: "criar", id: v.id },
    );
  },

  async actualizar(id, datos) {
    if (!State.vendedores.some((x) => x.id === id)) return Resultado.erro("nao_encontrado", "Vendedor não encontrado.");
    const v = this._normalizar(datos);
    const error = this._validar(v, id);
    if (error) return Resultado.erro("validacao", error);
    return State.executar(
      ["vendedores", "ventas"],
      () => {
        const idx = State.vendedores.findIndex((x) => x.id === id);
        const anterior = State.vendedores[idx];
        State.vendedores[idx] = { ...anterior, ...v };
        /* Se o nome mudou, atualiza o nome exibido nas vendas associadas */
        if (anterior.nombre !== v.nombre) {
          State.ventas.forEach((venta) => {
            if (venta.vendedorId === id) venta.vendedorNombre = v.nombre;
          });
        }
        return Resultado.ok({ vendedor: State.vendedores[idx] });
      },
      { entidade: "vendedor", acao: "atualizar", id },
    );
  },

  /* Exclusão lógica: arquivar tira o vendedor da equipe ativa e
     das novas vendas, mas NÃO apaga o registro nem as vendas
     históricas dele — faturamento, comissões e estoque já
     baixado permanecem íntegros. Pode ser restaurado depois. */
  async arquivar(id) {
    const atual = State.vendedores.find((x) => x.id === id);
    if (!atual) return Resultado.erro("nao_encontrado", "Vendedor não encontrado.");
    if (atual.arquivado === true) return Resultado.erro("estado_invalido", "O vendedor já está arquivado.");
    return State.executar(
      ["vendedores"],
      () => {
        const vendedor = State.vendedores.find((x) => x.id === id);
        vendedor.arquivado = true;
        vendedor.arquivadoEm = new Date().toISOString();
        const vendas = State.ventas.filter((venda) => venda.vendedorId === id).length;
        return Resultado.ok({ vendedor, vendasPreservadas: vendas });
      },
      { entidade: "vendedor", acao: "arquivar", id },
    );
  },

  async desarquivar(id) {
    const atual = State.vendedores.find((x) => x.id === id);
    if (!atual) return Resultado.erro("nao_encontrado", "Vendedor não encontrado.");
    if (atual.arquivado !== true) return Resultado.erro("estado_invalido", "O vendedor não está arquivado.");
    if (
      State.vendedores.some(
        (x) => x.id !== id && x.arquivado !== true && x.nombre.trim().toLowerCase() === atual.nombre.trim().toLowerCase(),
      )
    ) {
      return Resultado.erro("validacao", "Já existe um vendedor ativo com este nome. Renomeie antes de restaurar.");
    }
    return State.executar(
      ["vendedores"],
      () => {
        const vendedor = State.vendedores.find((x) => x.id === id);
        vendedor.arquivado = false;
        vendedor.arquivadoEm = null;
        return Resultado.ok({ vendedor });
      },
      { entidade: "vendedor", acao: "desarquivar", id },
    );
  },

  /* Compatibilidade: "excluir" vendedor agora arquiva (soft delete) */
  async eliminar(id) {
    return this.arquivar(id);
  },

  /* Desfazer arquivamento: se o vendedor ainda existe arquivado,
     apenas desarquiva (as vendas nunca saíram do histórico).
     Se o registro não existe (desfazer vindo de versão anterior,
     em que excluir apagava vendedor + vendas), reinsere o
     vendedor e as vendas removidas nas posições originais,
     baixando o estoque das válidas com checagem agregada. */
  async restaurar(vendedor, indice, vendasRemovidas) {
    if (!vendedor) return Resultado.erro("estado_invalido", "Vendedor inválido para restaurar.");
    const existente = State.vendedores.find((x) => x.id === vendedor.id);
    if (existente) {
      if (existente.arquivado === true) return this.desarquivar(vendedor.id);
      return Resultado.erro("estado_invalido", "O vendedor já está cadastrado.");
    }
    const lista = Array.isArray(vendasRemovidas) ? vendasRemovidas : [];
    if (lista.some(({ venda }) => State.ventas.some((x) => x.id === venda.id))) {
      return Resultado.erro("estado_invalido", "Parte das vendas já está no histórico.");
    }
    return State.executar(
      ["vendedores", "ventas", "productos"],
      () => {
        const porProduto = {};
        lista.forEach(({ venda }) => {
          if (venda.estado === "valida") {
            porProduto[venda.productoId] = (porProduto[venda.productoId] || 0) + venda.cantidad;
          }
        });
        for (const [productoId, qtd] of Object.entries(porProduto)) {
          const conflict = ServicioVentas._revisarStock(productoId, qtd);
          if (conflict) return Resultado.erro("estoque_insuficiente", `Não foi possível desfazer: ${conflict}`);
        }
        Object.entries(porProduto).forEach(([productoId, qtd]) => ServicioVentas._aplicarStock(productoId, qtd));
        const pos = Math.min(Math.max(0, indice || 0), State.vendedores.length);
        const copia = Utils.clonar(vendedor);
        copia.arquivado = false;
        copia.arquivadoEm = null;
        State.vendedores.splice(pos, 0, copia);
        [...lista]
          .sort((a, b) => a.indice - b.indice)
          .forEach(({ venda, indice: i }) => {
            State.ventas.splice(Math.min(i, State.ventas.length), 0, Utils.clonar(venda));
          });
        return Resultado.ok({ vendedor: State.vendedores[pos], vendasRestauradas: lista.length });
      },
      { entidade: "vendedor", acao: "restaurar", id: vendedor.id },
    );
  },

  obtener(id) {
    return State.vendedores.find((v) => v.id === id);
  },
};

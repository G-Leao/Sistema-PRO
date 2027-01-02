/* ============================================================
   STATE — estado em memória + migração segura dos dados existentes
   (formato antigo -> atual) sem perda de informação.

   - Registros desconhecidos/extras são PRESERVADOS (spread).
   - Nada é descartado silenciosamente: registros inválidos são
     mantidos no backup de migração (pro_backup_pre_v2).
   - Toda alteração passa por State.executar(): snapshot, mutação,
     persistência e rollback em caso de falha.
   ============================================================ */

const SCHEMA_VERSAO = 2;

/* Importação e migração tratam o arquivo como entrada não confiável:
   chaves capazes de poluir protótipos não são copiadas e todos os
   campos conhecidos são limitados aos mesmos tetos da interface. */
function _semChavesPerigosas(obj) {
  const copia = {};
  for (const [chave, valor] of Object.entries(obj || {})) {
    if (chave === "__proto__" || chave === "constructor" || chave === "prototype") continue;
    copia[chave] = valor;
  }
  return copia;
}
function _textoLimitado(valor, limite) {
  return String(valor === null || valor === undefined ? "" : valor).trim().slice(0, limite);
}
function _numeroLimitado(valor, min, max, padrao) {
  const n = Utils.parsearNumero(valor);
  if (isNaN(n)) return padrao;
  return Math.min(max, Math.max(min, n));
}
function _idSeguro(valor) {
  const id = _textoLimitado(valor, 80);
  return id || Utils.id();
}

function _ventaNormalizada(v) {
  if (!v || typeof v !== "object") return null;
  const valor = Utils.parsearNumero(v.valorFinal ?? v.valor);
  const valorUnitario = Utils.parsearNumero(v.valorUnitario);
  const cantidad = Utils.parsearNumero(v.cantidad);
  const fecha = Utils.normalizarFecha(v.fecha) || Utils.normalizarFecha(Utils.dmaAISO(v.data)) || Utils.ahora();
  return {
    ..._semChavesPerigosas(v),
    id: _idSeguro(v.id),
    productoId: _textoLimitado(v.productoId, 80),
    productoNombre: _textoLimitado(v.productoNombre || v.produto, LIMITES.nome) || "Produto",
    vendedorId: _textoLimitado(v.vendedorId, 80),
    vendedorNombre: _textoLimitado(v.vendedorNombre || v.vendedor, LIMITES.nome) || "Vendedor",
    cantidad: isNaN(cantidad) || cantidad <= 0 ? 1 : Math.min(LIMITES.quantidadeMax, cantidad),
    valorUnitario: Utils.redondear(
      _numeroLimitado(isNaN(valorUnitario) ? valor : valorUnitario, 0, LIMITES.valorMax, 0),
    ),
    descuento: Utils.redondear(_numeroLimitado(v.descuento, 0, LIMITES.valorMax, 0)),
    valorFinal: Utils.redondear(_numeroLimitado(valor, 0, LIMITES.valorMax, 0)),
    pagamento: FORMAS_PAGAMENTO.includes(v.pagamento) ? v.pagamento : "Outros",
    fecha,
    observacion: _textoLimitado(v.observacion, LIMITES.observacao),
    estado: v.estado === "anulada" ? "anulada" : "valida",
  };
}

function _productoDesdeString(nombre) {
  return {
    id: Utils.id(),
    nombre: String(nombre),
    sku: "",
    categoria: "",
    marca: "",
    precioCosto: 0,
    precioVenta: 0,
    stock: null,
    stockMin: 0,
    activo: true,
    imagen: "",
    arquivado: false,
    arquivadoEm: null,
  };
}

function _normalizarProductos(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .map((p) => {
      if (typeof p === "string") return _productoDesdeString(p);
      if (!p || typeof p !== "object") return null;
      const nombre = _textoLimitado(p.nombre || p.nome, LIMITES.nome);
      if (!nombre) return null;
      return {
        ..._semChavesPerigosas(p),
        id: _idSeguro(p.id),
        nombre,
        sku: _textoLimitado(p.sku, LIMITES.texto),
        categoria: _textoLimitado(p.categoria, LIMITES.texto),
        marca: _textoLimitado(p.marca, LIMITES.texto),
        precioCosto: Utils.redondear(_numeroLimitado(p.precioCosto, 0, LIMITES.valorMax, 0)),
        precioVenta: Utils.redondear(_numeroLimitado(p.precioVenta, 0, LIMITES.valorMax, 0)),
        /* null = sem controle de estoque (comportamento legado) */
        stock:
          p.stock === null || p.stock === undefined || p.stock === ""
            ? null
            : _numeroLimitado(p.stock, 0, LIMITES.estoqueMax, 0),
        stockMin: _numeroLimitado(p.stockMin, 0, LIMITES.estoqueMax, 0),
        activo: p.activo === undefined ? true : !!p.activo,
        imagen: Utils.urlSegura(p.imagen),
        /* Exclusão lógica (soft delete): dados antigos sem a flag
           continuam válidos e são tratados como não arquivados. */
        arquivado: !!p.arquivado,
        arquivadoEm: Utils.normalizarFecha(p.arquivadoEm) || null,
      };
    })
    .filter(Boolean);
}

function _vendedorDesdeString(nombre) {
  return { id: Utils.id(), nombre: String(nombre), foto: "", cargo: "", metaMensual: 0, comision: 0, arquivado: false, arquivadoEm: null };
}

function _normalizarVendedores(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .map((v) => {
      if (typeof v === "string") return _vendedorDesdeString(v);
      if (!v || typeof v !== "object") return null;
      const nombre = _textoLimitado(v.nombre || v.nome, LIMITES.nome);
      if (!nombre) return null;
      return {
        ..._semChavesPerigosas(v),
        id: _idSeguro(v.id),
        nombre,
        foto: Utils.urlSegura(v.foto),
        cargo: _textoLimitado(v.cargo, LIMITES.texto),
        metaMensual: Utils.redondear(_numeroLimitado(v.metaMensual, 0, LIMITES.valorMax, 0)),
        comision: Math.min(100, Math.max(0, Utils.parsearNumero(v.comision) || 0)),
        arquivado: !!v.arquivado,
        arquivadoEm: Utils.normalizarFecha(v.arquivadoEm) || null,
      };
    })
    .filter(Boolean);
}

const State = {
  ventas: [],
  vendedores: [],
  productos: [],
  config: { metas: { diaria: 0, mensual: 0 } },

  /* Contexto multiempresa FUTURO. Hoje é sempre nulo: o isolamento por
     empresa será garantido pelo backend, não por este objeto. */
  contexto: { empresaId: null, usuarioId: null },

  _ouvintes: [],

  /* Ponto de extensão para auditoria/rastreabilidade futura.
     Recebe { entidade, acao, id, em } a cada alteração confirmada. */
  aoMudar(fn) {
    this._ouvintes.push(fn);
  },
  _notificar(evento) {
    if (!evento) return;
    const completo = { ...evento, em: new Date().toISOString() };
    this._ouvintes.forEach((fn) => {
      try {
        fn(completo);
      } catch (e) {
        console.error(e);
      }
    });
  },

  async init() {
    await Store.criarBackupDeMigracao();
    await this._carregar();

    /* Só regrava se a migração realmente alterou algo */
    const mudou = (chave, valor) => JSON.stringify(valor) !== Store.textoBruto(chave);
    const C = Store.CHAVES;
    if (mudou(C.vendas, this.ventas)) await Store.guardarVendas(this.ventas);
    if (mudou(C.vendedores, this.vendedores)) await Store.guardarVendedores(this.vendedores);
    if (mudou(C.produtos, this.productos)) await Store.guardarProductos(this.productos);
    if (mudou(C.config, this.config)) await Store.guardarConfig(this.config);
  },

  /* Recarrega do armazenamento (ex.: alteração em outra aba) */
  async recarregar() {
    await this._carregar();
  },

  async _carregar() {
    const cfg = (await Store.carregarConfig()) || { metas: { diaria: 0, mensual: 0 } };
    this.config = _semChavesPerigosas(cfg);
    if (!this.config.metas || typeof this.config.metas !== "object") this.config.metas = {};
    this.config.metas.diaria = Math.max(0, Utils.parsearNumero(this.config.metas.diaria) || 0);
    this.config.metas.mensual = Math.max(0, Utils.parsearNumero(this.config.metas.mensual) || 0);
    const metaLegada = await Store.carregarMetaLegada();
    if (metaLegada > 0 && !(this.config.metas.diaria > 0)) this.config.metas.diaria = metaLegada;
    this.config.schemaVersao = SCHEMA_VERSAO;

    this.productos = _normalizarProductos(await Store.carregarProductos());
    this.vendedores = _normalizarVendedores(await Store.carregarVendedores());
    this.ventas = ((await Store.carregarVendas()) || []).map(_ventaNormalizada).filter(Boolean);

    /* Vincula vendas legadas aos cadastros atuais pelo nome */
    this.ventas.forEach((venta) => {
      if (!venta.productoId) {
        const p = this.productos.find(
          (x) => x.nombre.trim().toLowerCase() === String(venta.productoNombre).trim().toLowerCase(),
        );
        if (p) venta.productoId = p.id;
      }
      if (!venta.vendedorId) {
        const v = this.vendedores.find(
          (x) => x.nombre.trim().toLowerCase() === String(venta.vendedorNombre).trim().toLowerCase(),
        );
        if (v) venta.vendedorId = v.id;
      }
    });
  },

  _persistir(colecoes) {
    const tarefas = [];
    if (colecoes.includes("ventas")) tarefas.push(() => Store.guardarVendas(this.ventas));
    if (colecoes.includes("vendedores")) tarefas.push(() => Store.guardarVendedores(this.vendedores));
    if (colecoes.includes("productos")) tarefas.push(() => Store.guardarProductos(this.productos));
    if (colecoes.includes("config")) tarefas.push(() => Store.guardarConfig(this.config));
    return tarefas.reduce((p, t) => p.then(t), Promise.resolve());
  },

  /* Executa uma alteração de forma "transacional":
       colecoes: quais coleções serão tocadas (["ventas","productos"])
       mutador:  função síncrona que altera o estado e devolve um Resultado
       evento:   (opcional) { entidade, acao, id } para auditoria
     Se o mutador devolver erro ou a persistência falhar, o estado em
     memória (e o armazenamento, em melhor esforço) volta ao snapshot. */
  async executar(colecoes, mutador, evento) {
    const snap = {
      ventas: Utils.clonar(this.ventas),
      vendedores: Utils.clonar(this.vendedores),
      productos: Utils.clonar(this.productos),
      config: Utils.clonar(this.config),
    };
    const restaurar = () => {
      this.ventas = snap.ventas;
      this.vendedores = snap.vendedores;
      this.productos = snap.productos;
      this.config = snap.config;
    };
    let resultado;
    try {
      resultado = mutador();
      if (!resultado || !resultado.ok) {
        restaurar();
        return resultado || Resultado.erro("erro_interno", "Operação inválida.");
      }
      await this._persistir(colecoes);
    } catch (e) {
      console.error(e);
      restaurar();
      try {
        await this._persistir(colecoes); /* melhor esforço: regrava o snapshot */
      } catch (_) {
        /* mantém o erro original */
      }
      return Resultado.erro(
        "persistencia",
        "Não foi possível salvar os dados neste dispositivo (armazenamento cheio ou bloqueado). Nada foi alterado.",
      );
    }
    this._notificar(evento);
    return resultado;
  },
};

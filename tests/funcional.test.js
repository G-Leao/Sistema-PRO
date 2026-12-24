/* Testes funcionais em Node (sem navegador): carregam o núcleo e
   os serviços com localStorage simulado e exercitam as regras de
   negócio — backup/CSV (Fase 1), seed demo/undo/atalhos/máscara
   (Fase 2) e soft delete/margem/comissão/recibo (Fase 3).
   Uso: node tests/funcional.test.js  (ou npm test) */
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const repo = path.join(__dirname, "..");

const memoria = {};
const sandbox = {
  console,
  localStorage: {
    getItem: (k) => (k in memoria ? memoria[k] : null),
    setItem: (k, v) => {
      memoria[k] = String(v);
    },
    removeItem: (k) => {
      delete memoria[k];
    },
  },
  window: { addEventListener: () => {} },
  structuredClone: global.structuredClone,
  setTimeout,
  clearTimeout,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const codigo = [
  "js/core/utils.js",
  "js/core/store.js",
  "js/core/state.js",
  "js/services/metricas.service.js",
  "js/services/productos.service.js",
  "js/services/vendedores.service.js",
  "js/services/ventas.service.js",
  "js/services/backup.service.js",
  "js/services/demo.service.js",
]
  .map((f) => fs.readFileSync(path.join(repo, f), "utf8"))
  .join("\n");
vm.runInContext(
  codigo +
    "\n;globalThis.__exports = { Utils, State, Store, ServicoBackup, ServicoDemo, ServicioVentas, ServicioProductos, ServicioVendedores, ServicioMetricas };",
  sandbox,
);

const { Utils, State, ServicoBackup, ServicoDemo, ServicioVentas, ServicioProductos, ServicioVendedores, ServicioMetricas } =
  sandbox.__exports;
let pass = 0,
  fail = 0;
const ok = (nome, cond) => {
  cond ? pass++ : fail++;
  console.log(`${cond ? "PASS" : "FAIL"} ${nome}`);
};

(async () => {
  /* ===== Fase 1: backup JSON + CSV (dados antigos, sem flag) ===== */
  memoria.produtos = JSON.stringify([{ id: "p1", nombre: "Relógio Seiko", precioVenta: 899.9, stock: 3 }]);
  memoria.vendedores = JSON.stringify([{ id: "v1", nombre: "Gustavo", comision: 5 }]);
  memoria.vendas = JSON.stringify([
    { id: "s1", productoId: "p1", productoNombre: "Relógio Seiko", vendedorId: "v1", vendedorNombre: "Gustavo", cantidad: 1, valorUnitario: 899.9, descuento: 0, valorFinal: 899.9, pagamento: "PIX", fecha: "2026-12-24T10:30", observacion: '=teste; com "aspas"', estado: "valida" },
    { id: "s2", productoNombre: "Pulseira", vendedorNombre: "Gustavo", cantidad: 2, valorUnitario: 50, descuento: 10, valorFinal: 90, pagamento: "Dinheiro", fecha: "2026-12-23T09:00", estado: "anulada" },
  ]);
  memoria.config = JSON.stringify({ metas: { diaria: 1000, mensual: 20000 } });
  await State.init();
  ok("estado inicial carregado", State.ventas.length === 2 && State.productos.length === 1);
  ok("dado antigo sem flag = não arquivado", State.productos[0].arquivado === false && State.vendedores[0].arquivado === false);

  const backup = ServicoBackup.montar();
  ok("metadados do backup", backup.app === "pro-vendas" && backup.tipo === "backup" && backup.versao === 1);
  ok("data e schema no backup", !!backup.exportadoEm && backup.schemaVersao === 2);
  ok("contagens e config no backup", backup.contagens.vendas === 2 && backup.dados.config.metas.diaria === 1000);
  const textoBackup = JSON.stringify(backup);

  const antes = JSON.stringify(State.ventas);
  for (const [nome, conteudo] of [
    ["JSON quebrado", "{nao-json"],
    ["outro app", JSON.stringify({ app: "outro", tipo: "backup", versao: 1, dados: {} })],
    ["versão futura", JSON.stringify({ ...backup, versao: 99 })],
    ["vendas não-lista", JSON.stringify({ ...backup, dados: { ...backup.dados, vendas: {} } })],
    ["produto sem nome", JSON.stringify({ ...backup, dados: { ...backup.dados, produtos: [{ id: "x" }] } })],
    ["id duplicado", JSON.stringify({ ...backup, dados: { ...backup.dados, vendas: [backup.dados.vendas[0], backup.dados.vendas[0]] } })],
  ]) {
    const r = ServicoBackup.validar(conteudo);
    ok(`import inválido recusado sem tocar dados: ${nome}`, !r.ok && JSON.stringify(State.ventas) === antes);
  }

  const outro = JSON.parse(textoBackup);
  outro.dados.vendas = [outro.dados.vendas[0]];
  outro.dados.produtos[0].nombre = "Relógio Importado";
  const validado = ServicoBackup.validar(JSON.stringify(outro));
  ok("backup válido aprovado na validação", validado.ok && validado.data.contagens.vendas === 1);
  const resImport = await ServicoBackup.importar(validado.data);
  ok("import substituiu os dados", resImport.ok && State.ventas.length === 1 && State.productos[0].nombre === "Relógio Importado");
  ok("import persistiu no armazenamento", JSON.parse(memoria.vendas).length === 1);
  const copia = JSON.parse(memoria.pro_backup_pre_importacao);
  ok("cópia pré-importação guardada com dados antigos", !!copia && JSON.parse(copia.dados.vendas).length === 2);
  ok("round-trip export→validar", ServicoBackup.validar(JSON.stringify(ServicoBackup.montar())).ok);

  /* Backup antigo (sem flag arquivado) continua importável */
  const backupAntigo = JSON.parse(textoBackup);
  delete backupAntigo.dados.produtos[0].arquivado;
  delete backupAntigo.dados.vendedores[0].arquivado;
  const valAntigo = ServicoBackup.validar(JSON.stringify(backupAntigo));
  ok("backup antigo sem flag arquivado é aceito", valAntigo.ok && valAntigo.data.normalizado.produtos[0].arquivado === false);

  const csv = ServicoBackup.gerarCsvVendas(
    State.ventas.concat([
      { productoNombre: "Pulseira", vendedorNombre: "Gustavo", cantidad: 2, valorUnitario: 50, descuento: 10, valorFinal: 90, pagamento: "Dinheiro", fecha: "2026-12-23T09:00", estado: "anulada", observacion: "" },
    ]),
  );
  ok("CSV com BOM", csv.charCodeAt(0) === 0xfeff);
  ok("CSV cabeçalho em português com ;", csv.includes('"Data";"Produto";"Quantidade"'));
  ok("CSV data e decimal com vírgula", csv.includes('"24/12/2026 10:30"') && csv.includes('"899,90"'));
  ok("CSV situação traduzida", csv.includes('"Anulada"') && csv.includes('"Válida"'));
  ok("CSV neutraliza fórmula e escapa aspas", csv.includes("\"'=teste; com \"\"aspas\"\"\""));

  /* ===== Fase 2: seed demo, undo, atalhos, máscara ===== */
  const resDemo = await ServicoDemo.carregar();
  ok("seed carrega", resDemo.ok && resDemo.data.produtos === 8 && resDemo.data.vendedores === 4 && resDemo.data.vendas >= 30);
  ok("seed marcada como demo", ServicoDemo.estaAtiva() && State.productos.every((p) => p.demo));
  ok("seed tem venda de hoje", State.ventas.some((v) => Utils.claveDia(v.fecha) === Utils.hoyDia()));
  ok("seed persiste no localStorage", JSON.parse(memoria.produtos).length === 8);
  const ids = new Set(State.ventas.map((v) => v.id));
  ok("ids de venda únicos", ids.size === State.ventas.length);
  ok(
    "vendas referenciam cadastros",
    State.ventas.every(
      (v) => State.productos.some((p) => p.id === v.productoId) && State.vendedores.some((x) => x.id === v.vendedorId),
    ),
  );

  /* Undo venda (estoque) */
  const venda = State.ventas.find(
    (v) => v.estado === "valida" && State.productos.find((p) => p.id === v.productoId).stock !== null,
  );
  const prodVenda = State.productos.find((p) => p.id === venda.productoId);
  const estoqueAntes = prodVenda.stock;
  const idxV = State.ventas.findIndex((v) => v.id === venda.id);
  const snapV = Utils.clonar(venda);
  await ServicioVentas.eliminar(venda.id);
  ok("excluir venda devolve estoque", prodVenda.stock === Utils.redondear(estoqueAntes + venda.cantidad));
  const rV = await ServicioVentas.restaurar(snapV, idxV);
  ok("undo venda restaura e baixa estoque", rV.ok && State.ventas[idxV].id === venda.id && prodVenda.stock === estoqueAntes);

  const snapV2 = Utils.clonar(venda);
  await ServicioVentas.eliminar(venda.id);
  prodVenda.stock = 0;
  const rV2 = await ServicioVentas.restaurar(snapV2, idxV);
  ok("undo venda sem estoque recusado sem inserir", !rV2.ok && !State.ventas.some((v) => v.id === venda.id));
  prodVenda.stock = estoqueAntes + venda.cantidad;
  await ServicioVentas.restaurar(snapV2, idxV);

  /* Undo excluir todas */
  const snapTodas = Utils.clonar(State.ventas);
  const estoques2 = Object.fromEntries(State.productos.map((p) => [p.id, p.stock]));
  await ServicioVentas.eliminarTodas();
  ok("excluir todas limpa histórico", State.ventas.length === 0);
  const rTodas = await ServicioVentas.restaurarTodas(snapTodas);
  ok(
    "undo todas restaura histórico e estoque",
    rTodas.ok && State.ventas.length === snapTodas.length && State.productos.every((p) => p.stock === estoques2[p.id]),
  );

  /* Atalhos (regra pura) */
  ok("atalho N", Utils.atalhoAcao("n", {}) === "nova-venda");
  ok("atalho /", Utils.atalhoAcao("/", {}) === "buscar");
  ok("atalho 1-5", Utils.atalhoAcao("1", {}) === "tela:dashboard" && Utils.atalhoAcao("5", {}) === "tela:vendedores");
  ok("atalho bloqueado editando", Utils.atalhoAcao("n", { editando: true }) === null);
  ok("atalho bloqueado com modal", Utils.atalhoAcao("3", { modalAberto: true }) === null);
  ok("atalho bloqueado com modificador", Utils.atalhoAcao("n", { comModificador: true }) === null);
  ok("tecla comum não dispara", Utils.atalhoAcao("a", {}) === null && Utils.atalhoAcao("6", {}) === null);

  /* Máscara de moeda */
  ok("máscara centavos", Utils.mascaraMoeda("1") === "0,01" && Utils.mascaraMoeda("123") === "1,23");
  ok("máscara milhar", Utils.mascaraMoeda("123456") === "1.234,56");
  ok("máscara limpa não-dígitos", Utils.mascaraMoeda("R$ 1.234,56") === "1.234,56");
  ok("máscara vazia", Utils.mascaraMoeda("") === "" && Utils.mascaraMoeda("abc") === "");
  ok("moedaParaCampo", Utils.moedaParaCampo(1234.5) === "1.234,50" && Utils.moedaParaCampo(0) === "0,00");
  ok("round-trip máscara->número", Utils.parsearNumero(Utils.mascaraMoeda("987654")) === 9876.54);
  ok("valor interno preservado", Utils.parsearNumero(Utils.moedaParaCampo(49.9)) === 49.9);

  /* ===== Fase 3: soft delete (arquivar sem apagar histórico) ===== */
  const vend = State.vendedores[1];
  const vendasDoVend = State.ventas.filter((v) => v.vendedorId === vend.id).length;
  const totalVendas = State.ventas.length;
  const estoquesAntes = Object.fromEntries(State.productos.map((p) => [p.id, p.stock]));
  const rArqVend = await ServicioVendedores.arquivar(vend.id);
  ok("arquivar vendedor mantém registro", rArqVend.ok && State.vendedores.some((v) => v.id === vend.id && v.arquivado === true));
  ok("arquivar vendedor preserva vendas", State.ventas.length === totalVendas && State.ventas.filter((v) => v.vendedorId === vend.id).length === vendasDoVend);
  ok("arquivar vendedor não mexe no estoque", State.productos.every((p) => p.stock === estoquesAntes[p.id]));
  ok("arquivar de novo é recusado", !(await ServicioVendedores.arquivar(vend.id)).ok);
  ok("ranking da equipe exclui arquivado", !ServicioMetricas.rankingEquipe().some((r) => r.vendedor.id === vend.id));

  const prodAtivo = State.productos.find((p) => p.activo !== false && p.stock > 0);
  const vendaArquivado = await ServicioVentas.registrar({
    productoId: prodAtivo.id, cantidad: 1, valorUnitario: prodAtivo.precioVenta, descuento: 0,
    pagamento: "PIX", vendedorId: vend.id, fecha: "", observacion: "",
  });
  ok("venda nova com vendedor arquivado é recusada", !vendaArquivado.ok && /arquivado/.test(vendaArquivado.error.message));

  /* Editar venda antiga do arquivado continua permitido */
  const vendaAntiga = State.ventas.find((v) => v.vendedorId === vend.id);
  if (vendaAntiga) {
    const rEdicao = await ServicioVentas.actualizar(vendaAntiga.id, {
      productoId: vendaAntiga.productoId, cantidad: vendaAntiga.cantidad,
      valorUnitario: vendaAntiga.valorUnitario, descuento: vendaAntiga.descuento,
      pagamento: vendaAntiga.pagamento, vendedorId: vendaAntiga.vendedorId,
      fecha: vendaAntiga.fecha, observacion: "editada com vendedor arquivado",
    });
    ok("editar venda antiga de arquivado é permitido", rEdicao.ok);
  }

  const rDesVend = await ServicioVendedores.desarquivar(vend.id);
  ok("desarquivar vendedor restaura equipe", rDesVend.ok && vend.arquivado === false && vend.arquivadoEm === null);
  ok("desarquivar quem não está arquivado é recusado", !(await ServicioVendedores.desarquivar(vend.id)).ok);

  /* Nome de arquivado pode ser reutilizado; restaurar com conflito é recusado */
  await ServicioVendedores.arquivar(vend.id);
  const rNovoMesmoNome = await ServicioVendedores.crear({ nombre: vend.nombre, cargo: "Novo", metaMensual: 0, comision: 2 });
  ok("nome de vendedor arquivado pode ser reutilizado", rNovoMesmoNome.ok);
  const rConflito = await ServicioVendedores.desarquivar(vend.id);
  ok("restaurar com nome em uso é recusado", !rConflito.ok);
  await ServicioVendedores.arquivar(rNovoMesmoNome.data.vendedor.id);
  ok("restaurar após liberar o nome funciona", (await ServicioVendedores.desarquivar(vend.id)).ok);

  /* Produto: arquivar preserva histórico/estoque e bloqueia venda nova */
  const prod = State.productos[2];
  const vendasDoProd = State.ventas.filter((v) => v.productoId === prod.id).length;
  const estoqueProd = prod.stock;
  const snapP = Utils.clonar(prod);
  const idxP = State.productos.findIndex((p) => p.id === prod.id);
  ok("arquivar produto mantém registro", (await ServicioProductos.arquivar(prod.id)).ok && prod.arquivado === true);
  ok("arquivar produto preserva vendas e estoque",
    State.ventas.filter((v) => v.productoId === prod.id).length === vendasDoProd && prod.stock === estoqueProd);
  const vendaProdArq = await ServicioVentas.registrar({
    productoId: prod.id, cantidad: 1, valorUnitario: prod.precioVenta, descuento: 0,
    pagamento: "PIX", vendedorId: State.vendedores[0].id, fecha: "", observacion: "",
  });
  ok("venda nova com produto arquivado é recusada", !vendaProdArq.ok && /arquivado/.test(vendaProdArq.error.message));
  const rUndoProd = await ServicioProductos.restaurar(snapP, idxP);
  ok("desfazer arquivamento desarquiva", rUndoProd.ok && prod.arquivado === false);
  ok("restaurar produto já ativo é recusado", !(await ServicioProductos.restaurar(snapP, idxP)).ok);
  ok("eliminar produto = arquivar (compatibilidade)",
    (await ServicioProductos.eliminar(prod.id)).ok && prod.arquivado === true);
  await ServicioProductos.desarquivar(prod.id);

  /* Backup com arquivados faz round-trip */
  await ServicioVendedores.arquivar(vend.id);
  const backupArq = ServicoBackup.montar();
  const valArq = ServicoBackup.validar(JSON.stringify(backupArq));
  ok("backup preserva flag arquivado",
    valArq.ok && valArq.data.normalizado.vendedores.find((v) => v.id === vend.id).arquivado === true);
  await ServicioVendedores.desarquivar(vend.id);

  /* ===== Fase 3: margem negativa ===== */
  const prodCusto = State.productos.find((p) => p.precioCosto > 0);
  const margemNeg = ServicioVentas.margemVenda({
    productoId: prodCusto.id, cantidad: 2, valorUnitario: prodCusto.precioCosto - 1, descuento: 0,
  });
  ok("margem negativa detectada", !!margemNeg && margemNeg.negativa && margemNeg.margem === -2);
  const margemDesconto = ServicioVentas.margemVenda({
    productoId: prodCusto.id, cantidad: 1, valorUnitario: prodCusto.precioVenta,
    descuento: prodCusto.precioVenta - prodCusto.precioCosto + 5,
  });
  ok("desconto que fura o custo gera margem negativa", !!margemDesconto && margemDesconto.negativa);
  const margemPos = ServicioVentas.margemVenda({
    productoId: prodCusto.id, cantidad: 1, valorUnitario: prodCusto.precioVenta, descuento: 0,
  });
  ok("margem positiva não alerta", !!margemPos && !margemPos.negativa && margemPos.margem > 0);
  ok("sem custo cadastrado não há margem",
    ServicioVentas.margemVenda({ productoId: "inexistente", cantidad: 1, valorUnitario: 10, descuento: 0 }) === null);

  /* ===== Fase 3: comissão por período ===== */
  const hoje = Utils.hoyDia();
  const mesAtual = hoje.slice(0, 7);
  const relMes = ServicioMetricas.comissoesPorPeriodo(`${mesAtual}-01`, hoje);
  ok("comissão do mês atual soma as linhas",
    relMes.totalComissao === Utils.redondear(relMes.linhas.reduce((s, l) => s + l.comision, 0)));
  ok("comissão usa a taxa de cada vendedor",
    relMes.linhas.every((l) => l.comision === Utils.redondear(l.total * (l.comisionPct / 100))));
  const relTudo = ServicioMetricas.comissoesPorPeriodo(null, null);
  const totalValido = Utils.redondear(
    State.ventas.filter((v) => v.estado === "valida").reduce((s, v) => s + v.valorFinal, 0),
  );
  ok("período todo = faturamento válido total", relTudo.totalVendido === totalValido);
  const relVazio = ServicioMetricas.comissoesPorPeriodo("2000-01-01", "2000-01-31");
  ok("período sem vendas zera comissões", relVazio.totalComissao === 0 && relVazio.numVendas === 0);
  await ServicioVendedores.arquivar(vend.id);
  const relArq = ServicioMetricas.comissoesPorPeriodo(null, null);
  ok("arquivado com vendas entra no relatório de comissão",
    relArq.linhas.some((l) => l.vendedor.id === vend.id && l.arquivado && l.num > 0));
  await ServicioVendedores.desarquivar(vend.id);

  /* ===== Fase 3: recibo ===== */
  const vendaRecibo = State.ventas.find((v) => v.estado === "valida");
  const recibo = ServicioVentas.recibo(vendaRecibo);
  ok("recibo tem produto, vendedor e total",
    !!recibo && recibo.linhas.some(([k]) => k === "Produto") &&
    recibo.linhas.some(([k]) => k === "Vendedor") &&
    recibo.total === Utils.moneda(vendaRecibo.valorFinal));
  ok("recibo de venda válida sem carimbo de anulada", recibo.situacao === null);
  const reciboAnulada = ServicioVentas.recibo({ ...vendaRecibo, estado: "anulada" });
  ok("recibo de anulada é marcado", reciboAnulada.situacao === "ANULADA");
  ok("recibo inválido devolve null", ServicioVentas.recibo(null) === null);

  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

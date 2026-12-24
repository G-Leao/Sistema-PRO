/* ============================================================
   SERVIÇO DE DEMONSTRAÇÃO — dados fictícios realistas para
   conhecer o sistema (e para a vitrine). Tudo local: carregar a
   demo substitui as coleções pela transação do State, com
   confirmação prévia na UI quando já existem dados.
   Os registros levam ids "demo-*" e config.demo = true, para
   ficar claro que não são dados reais do negócio.
   ============================================================ */

const ServicoDemo = {
  temDados() {
    return !!(State.ventas.length || State.productos.length || State.vendedores.length);
  },

  estaAtiva() {
    return !!(State.config && State.config.demo);
  },

  /* Gera o conjunto completo (produtos, vendedores, vendas do mês
     corrente e metas). As datas são relativas a hoje para o
     dashboard sempre mostrar movimento recente. */
  gerar() {
    const produtos = [
      ["demo-prod-1", "Camiseta básica algodão", "CAM-001", "Vestuário", "Marca Sul", 24.9, 49.9, 86, 20],
      ["demo-prod-2", "Calça jeans slim", "CAL-002", "Vestuário", "Marca Sul", 62, 129.9, 34, 10],
      ["demo-prod-3", "Tênis corrida leve", "TEN-003", "Calçados", "Passo Livre", 118, 229.9, 18, 6],
      ["demo-prod-4", "Boné aba curva", "BON-004", "Acessórios", "Marca Sul", 15.5, 39.9, 4, 10],
      ["demo-prod-5", "Mochila urbana 20L", "MOC-005", "Acessórios", "Trilha", 74, 159.9, 22, 5],
      ["demo-prod-6", "Garrafa térmica 750ml", "GAR-006", "Utilidades", "Trilha", 21, 54.9, 57, 15],
      ["demo-prod-7", "Relógio analógico couro", "REL-007", "Acessórios", "Tempo", 145, 299.9, 0, 3],
      ["demo-prod-8", "Fone bluetooth intra", "FON-008", "Eletrônicos", "SomMax", 68, 149.9, 41, 8],
    ].map(([id, nombre, sku, categoria, marca, precioCosto, precioVenta, stock, stockMin]) => ({
      id, nombre, sku, categoria, marca, precioCosto, precioVenta, stock, stockMin,
      activo: true, imagen: "", arquivado: false, arquivadoEm: null, demo: true,
    }));

    const vendedores = [
      ["demo-vend-1", "Ana Ribeiro", "Vendedora sênior", 30000, 5],
      ["demo-vend-2", "Bruno Costa", "Vendedor", 22000, 4],
      ["demo-vend-3", "Carla Mendes", "Vendedora", 22000, 4.5],
      ["demo-vend-4", "Diego Santos", "Vendedor júnior", 15000, 3],
    ].map(([id, nombre, cargo, metaMensual, comision]) => ({
      id, nombre, foto: "", cargo, metaMensual, comision, arquivado: false, arquivadoEm: null, demo: true,
    }));

    /* Vendas determinísticas espalhadas pelos últimos 21 dias
       (incluindo hoje), para gráficos e ranking fazerem sentido. */
    const pagamentos = ["PIX", "Crédito", "Débito", "Dinheiro", "PIX", "Crédito"];
    const vendas = [];
    let seq = 0;
    for (let dia = 20; dia >= 0; dia--) {
      const porDia = dia === 0 ? 4 : 1 + ((dia * 7) % 3); /* 1–3 por dia, 4 hoje */
      for (let i = 0; i < porDia; i++) {
        seq++;
        const producto = produtos[(seq * 3 + dia) % produtos.length];
        const vendedor = vendedores[(seq + dia) % vendedores.length];
        const cantidad = 1 + (seq % 3 === 0 ? 1 : 0);
        const descuento = seq % 5 === 0 ? Utils.redondear(producto.precioVenta * 0.1) : 0;
        const bruto = Utils.redondear(cantidad * producto.precioVenta);
        const hora = 9 + ((seq * 2) % 9);
        const minuto = (seq * 13) % 60;
        const p = (n) => String(n).padStart(2, "0");
        vendas.push({
          id: `demo-venda-${seq}`,
          productoId: producto.id,
          productoNombre: producto.nombre,
          vendedorId: vendedor.id,
          vendedorNombre: vendedor.nombre,
          cantidad,
          valorUnitario: producto.precioVenta,
          descuento,
          valorFinal: Utils.redondear(Math.max(0, bruto - descuento)),
          pagamento: pagamentos[seq % pagamentos.length],
          fecha: `${Utils.diaRelativo(-dia)}T${p(hora)}:${p(minuto)}`,
          observacion: "",
          estado: seq % 17 === 0 ? "anulada" : "valida",
          demo: true,
        });
      }
    }

    return {
      produtos,
      vendedores,
      vendas,
      config: {
        metas: { diaria: 1500, mensual: 30000 },
        schemaVersao: SCHEMA_VERSAO,
        demo: true,
        demoCarregadaEm: new Date().toISOString(),
      },
    };
  },

  /* Substitui todos os dados pela demo (transacional, com rollback) */
  async carregar() {
    const demo = this.gerar();
    return State.executar(
      ["ventas", "vendedores", "productos", "config"],
      () => {
        State.productos = demo.produtos;
        State.vendedores = demo.vendedores;
        State.ventas = demo.vendas;
        State.config = demo.config;
        return Resultado.ok({
          produtos: demo.produtos.length,
          vendedores: demo.vendedores.length,
          vendas: demo.vendas.length,
        });
      },
      { entidade: "demo", acao: "carregar" },
    );
  },
};

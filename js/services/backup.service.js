/* ============================================================
   SERVIÇO BACKUP — exportar/importar os dados locais em JSON.

   O arquivo exportado carrega metadados (app, versão do formato,
   versão do schema e data) e as quatro coleções. A importação
   VALIDA o esquema inteiro antes de tocar em qualquer dado:
   arquivo inválido não altera nada. Antes de substituir, uma
   cópia do estado atual é guardada no armazenamento local
   (chave pro_backup_pre_importacao) para reversão manual.
   ============================================================ */

const BACKUP_APP = "pro-vendas";
const BACKUP_VERSAO = 1;
const BACKUP_MAX_REGISTROS = 100000;

function _backupErro(mensagem) {
  return Resultado.erro("backup_invalido", mensagem);
}

function _idsDuplicados(lista) {
  const vistos = new Set();
  for (const item of lista) {
    if (!item.id) continue;
    if (vistos.has(item.id)) return true;
    vistos.add(item.id);
  }
  return false;
}

const ServicoBackup = {
  /* Monta o objeto do arquivo de backup a partir do estado atual */
  montar() {
    return {
      app: BACKUP_APP,
      tipo: "backup",
      versao: BACKUP_VERSAO,
      schemaVersao: SCHEMA_VERSAO,
      exportadoEm: new Date().toISOString(),
      contagens: {
        vendas: State.ventas.length,
        produtos: State.productos.length,
        vendedores: State.vendedores.length,
      },
      dados: {
        vendas: Utils.clonar(State.ventas),
        produtos: Utils.clonar(State.productos),
        vendedores: Utils.clonar(State.vendedores),
        config: Utils.clonar(State.config),
      },
    };
  },

  /* Valida o conteúdo de um arquivo de backup SEM alterar dados.
     Devolve { ok, data: { backup, normalizado } } ou erro legível. */
  validar(conteudo) {
    let backup = conteudo;
    if (typeof conteudo === "string") {
      try {
        backup = JSON.parse(conteudo);
      } catch (e) {
        return _backupErro("O arquivo não é um JSON válido. Nenhum dado foi alterado.");
      }
    }
    if (!backup || typeof backup !== "object" || Array.isArray(backup)) {
      return _backupErro("O arquivo não parece ser um backup do Pro Vendas. Nenhum dado foi alterado.");
    }
    if (backup.app !== BACKUP_APP || backup.tipo !== "backup") {
      return _backupErro("Este arquivo não é um backup do Pro Vendas. Nenhum dado foi alterado.");
    }
    if (backup.versao !== BACKUP_VERSAO) {
      return _backupErro(
        `Versão de backup não suportada (${backup.versao}). Atualize o sistema e tente de novo. Nenhum dado foi alterado.`,
      );
    }
    if (typeof backup.schemaVersao === "number" && backup.schemaVersao > SCHEMA_VERSAO) {
      return _backupErro("Este backup veio de uma versão mais nova do sistema. Nenhum dado foi alterado.");
    }

    const dados = backup.dados;
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
      return _backupErro("Backup sem a seção de dados. Nenhum dado foi alterado.");
    }
    for (const chave of ["vendas", "produtos", "vendedores"]) {
      if (!Array.isArray(dados[chave])) {
        return _backupErro(`Backup inválido: "${chave}" deveria ser uma lista. Nenhum dado foi alterado.`);
      }
      if (dados[chave].length > BACKUP_MAX_REGISTROS) {
        return _backupErro(`Backup grande demais em "${chave}". Nenhum dado foi alterado.`);
      }
      if (dados[chave].some((item) => !item || typeof item !== "object" || Array.isArray(item))) {
        return _backupErro(`Backup inválido: há registros malformados em "${chave}". Nenhum dado foi alterado.`);
      }
    }
    if (!dados.config || typeof dados.config !== "object" || Array.isArray(dados.config)) {
      return _backupErro('Backup inválido: "config" deveria ser um objeto. Nenhum dado foi alterado.');
    }
    const metas = dados.config.metas;
    if (metas !== undefined) {
      if (!metas || typeof metas !== "object" || Array.isArray(metas)) {
        return _backupErro("Backup inválido: metas malformadas na configuração. Nenhum dado foi alterado.");
      }
      for (const campo of ["diaria", "mensual"]) {
        if (metas[campo] !== undefined && !Number.isFinite(Utils.parsearNumero(metas[campo]))) {
          return _backupErro("Backup inválido: valor de meta não numérico. Nenhum dado foi alterado.");
        }
      }
    }

    /* Normaliza com as mesmas regras da migração. Se a normalização
       descartaria algum registro, o arquivo é recusado inteiro —
       importação nunca perde registro em silêncio. */
    const produtos = _normalizarProductos(dados.produtos);
    const vendedores = _normalizarVendedores(dados.vendedores);
    const vendas = dados.vendas.map(_ventaNormalizada).filter(Boolean);
    if (produtos.length !== dados.produtos.length) {
      return _backupErro("Backup inválido: há produtos sem nome. Nenhum dado foi alterado.");
    }
    if (vendedores.length !== dados.vendedores.length) {
      return _backupErro("Backup inválido: há vendedores sem nome. Nenhum dado foi alterado.");
    }
    if (vendas.length !== dados.vendas.length) {
      return _backupErro("Backup inválido: há vendas malformadas. Nenhum dado foi alterado.");
    }
    if (_idsDuplicados(vendas) || _idsDuplicados(produtos) || _idsDuplicados(vendedores)) {
      return _backupErro("Backup inválido: há registros com identificador duplicado. Nenhum dado foi alterado.");
    }

    const config = _semChavesPerigosas(Utils.clonar(dados.config));
    if (!config.metas || typeof config.metas !== "object") config.metas = {};
    config.metas.diaria = Math.max(0, Utils.parsearNumero(config.metas.diaria) || 0);
    config.metas.mensual = Math.max(0, Utils.parsearNumero(config.metas.mensual) || 0);
    config.schemaVersao = SCHEMA_VERSAO;

    return Resultado.ok({
      backup,
      normalizado: { vendas, produtos, vendedores, config },
      contagens: { vendas: vendas.length, produtos: produtos.length, vendedores: vendedores.length },
    });
  },

  /* Substitui todos os dados pelos do backup já validado.
     Guarda cópia do estado anterior e usa a transação do State
     (snapshot + rollback) para nunca ficar no meio do caminho. */
  async importar(validado) {
    const { normalizado } = validado;
    const copiaOk = await Store.criarCopiaAntesImportacao();
    if (!copiaOk) {
      return Resultado.erro(
        "persistencia",
        "Não foi possível guardar a cópia de segurança dos dados atuais. Importação cancelada, nada foi alterado.",
      );
    }
    return State.executar(
      ["ventas", "vendedores", "productos", "config"],
      () => {
        State.ventas = normalizado.vendas;
        State.vendedores = normalizado.vendedores;
        State.productos = normalizado.produtos;
        State.config = normalizado.config;
        return Resultado.ok({ contagens: validado.contagens });
      },
      { entidade: "backup", acao: "importar", id: null },
    );
  },

  /* CSV das vendas recebidas (já filtradas pela tela de histórico).
     Formato pensado para planilha em português: separador ";",
     decimais com vírgula, datas DD/MM/AAAA e BOM para o Excel
     reconhecer os acentos. */
  gerarCsvVendas(vendas) {
    const numero = (n, casas) =>
      (Number(n) || 0).toLocaleString("pt-BR", {
        minimumFractionDigits: casas,
        maximumFractionDigits: casas,
        useGrouping: false,
      });
    const campo = (valor) => {
      let texto = String(valor === null || valor === undefined ? "" : valor);
      /* Neutraliza fórmula de planilha vinda de texto digitado */
      if (/^\s*[=+\-@]/.test(texto) || /^[\t\r]/.test(texto)) texto = "'" + texto;
      return `"${texto.replace(/"/g, '""')}"`;
    };
    const linhas = [
      ["Data", "Produto", "Quantidade", "Valor unitário", "Desconto", "Valor final", "Vendedor", "Pagamento", "Situação", "Observações"],
    ];
    (vendas || []).forEach((v) => {
      linhas.push([
        Utils.fmtFechaHora(v.fecha),
        v.productoNombre,
        numero(v.cantidad, Number.isInteger(Number(v.cantidad)) ? 0 : 3),
        numero(v.valorUnitario, 2),
        numero(v.descuento, 2),
        numero(v.valorFinal, 2),
        v.vendedorNombre,
        v.pagamento,
        v.estado === "valida" ? "Válida" : "Anulada",
        v.observacion || "",
      ]);
    });
    return "\ufeff" + linhas.map((linha) => linha.map(campo).join(";")).join("\r\n") + "\r\n";
  },
};

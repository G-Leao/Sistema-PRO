/* ============================================================
   BACKUP (UI) — botões de exportar/importar na sidebar e
   download de arquivos gerados no navegador.
   A regra (montar/validar/importar) vive em backup.service.js.
   ============================================================ */

const BACKUP_MAX_BYTES = 10 * 1024 * 1024; /* 10 MB */

function _nomeArquivoBackup(prefixo, extensao) {
  const f = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const data = `${f.getFullYear()}-${p(f.getMonth() + 1)}-${p(f.getDate())}`;
  const hora = `${p(f.getHours())}${p(f.getMinutes())}`;
  return `${prefixo}-${data}-${hora}.${extensao}`;
}

/* Dispara o download de um conteúdo gerado localmente */
function baixarArquivo(nome, conteudo, tipoMime) {
  const blob = new Blob([conteudo], { type: tipoMime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

registrarAcoes({
  exportarBackup: () => {
    const backup = ServicoBackup.montar();
    baixarArquivo(
      _nomeArquivoBackup("pro-vendas-backup", "json"),
      JSON.stringify(backup, null, 2),
      "application/json",
    );
    toast("Backup gerado. Guarde o arquivo em um lugar seguro.", "exito");
  },

  importarBackup: () => {
    const input = document.getElementById("arquivoBackup");
    if (input) input.click();
  },

  arquivoBackupSelecionado: async (ds, el) => {
    const arquivo = el.files && el.files[0];
    el.value = ""; /* permite escolher o mesmo arquivo de novo */
    if (!arquivo) return;
    if (arquivo.size > BACKUP_MAX_BYTES) {
      return toast("Arquivo grande demais para um backup (limite de 10 MB). Nenhum dado foi alterado.", "error");
    }

    let texto;
    try {
      texto = await arquivo.text();
    } catch (e) {
      return toast("Não foi possível ler o arquivo. Nenhum dado foi alterado.", "error");
    }

    const validado = ServicoBackup.validar(texto);
    if (!validado.ok) return toast(validado.error.message, "error");

    const { contagens, backup } = validado.data;
    const quando = backup.exportadoEm ? Utils.fmtFechaHora(String(backup.exportadoEm).slice(0, 16)) : "data desconhecida";
    confirmarAccion(
      "Importar backup",
      `O backup de ${quando} tem ${contagens.vendas} venda(s), ${contagens.produtos} produto(s) e ${contagens.vendedores} vendedor(es). ` +
        "Importar SUBSTITUI todos os dados atuais pelos do arquivo. Uma cópia dos dados atuais será guardada neste dispositivo antes da troca.",
      async () => {
        const res = await ServicoBackup.importar(validado.data);
        if (!res.ok) return toast(res.error.message, "error");
        atualizarTudo();
        toast("Backup importado com sucesso.", "exito");
      },
      "Importar e substituir",
    );
  },
});

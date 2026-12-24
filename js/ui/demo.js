/* ============================================================
   DEMONSTRAÇÃO (UI) — botão "Restaurar demo" na sidebar e
   aviso de que os dados exibidos são fictícios.
   A geração/substituição vive em demo.service.js.
   ============================================================ */

function atualizarAvisoDemo() {
  const el = document.getElementById("demoAviso");
  if (!el) return;
  el.textContent = ServicoDemo.estaAtiva()
    ? "Dados de demonstração carregados (fictícios). Restaure quando quiser ou cadastre os seus por cima."
    : "Explore com dados fictícios de produtos, vendedores e vendas.";
}

async function _carregarDemo() {
  const res = await ServicoDemo.carregar();
  if (!res.ok) return toast(res.error.message, "error");
  atualizarTudo();
  trocarTela("dashboard");
  toast(
    `Demo carregada: ${res.data.produtos} produtos, ${res.data.vendedores} vendedores e ${res.data.vendas} vendas fictícias.`,
    "exito",
  );
}

registrarAcoes({
  carregarDemo: () => {
    if (!ServicoDemo.temDados()) return _carregarDemo();
    confirmarAccion(
      "Restaurar dados de demonstração",
      "Os dados atuais serão SUBSTITUÍDOS pelos dados fictícios da demonstração. Se quiser guardar os atuais, exporte um backup antes. Continuar?",
      _carregarDemo,
      "Substituir pelos dados demo",
    );
  },
});

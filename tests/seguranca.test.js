/* Testes de segurança do modelo local, sem backend: entrada não
   confiável (backup, texto, URL, CSV), CSP e exclusão de dados. */
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const repo = path.join(__dirname, "..");
const memoria = {};
const sandbox = {
  console,
  crypto: globalThis.crypto,
  localStorage: {
    getItem: (k) => (k in memoria ? memoria[k] : null),
    setItem: (k, v) => { memoria[k] = String(v); },
    removeItem: (k) => { delete memoria[k]; },
    key: (i) => Object.keys(memoria)[i] || null,
    get length() { return Object.keys(memoria).length; },
  },
  window: { addEventListener: () => {} },
  structuredClone: global.structuredClone,
  setTimeout,
  clearTimeout,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
const codigo = [
  "js/core/utils.js", "js/core/store.js", "js/core/state.js",
  "js/services/metricas.service.js", "js/services/productos.service.js",
  "js/services/vendedores.service.js", "js/services/ventas.service.js",
  "js/services/backup.service.js", "js/services/demo.service.js",
].map((f) => fs.readFileSync(path.join(repo, f), "utf8")).join("\n");
vm.runInContext(codigo + "\n;globalThis.__exports = { Utils, State, Store, ServicoBackup, ServicioVentas };", sandbox);
const { Utils, State, Store, ServicoBackup, ServicioVentas } = sandbox.__exports;
let pass = 0, fail = 0;
const ok = (nome, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${nome}`); };

(async () => {
  await State.init();
  ok("escape de script", Utils.esc('<img src=x onerror="a">') === "&lt;img src=x onerror=&quot;a&quot;&gt;");
  ok("URL javascript recusada", Utils.urlSegura("javascript:alert(1)") === "");
  ok("URL http recusada", Utils.urlSegura("http://exemplo.com/a.png") === "");
  ok("URL SVG data recusada", Utils.urlSegura("data:image/svg+xml;base64,PHN2Zz4=") === "");
  ok("URL https aceita", Utils.urlSegura("https://exemplo.com/a.png") !== "");
  ok("id com fonte criptográfica", /^id_[0-9a-f-]{36}$/.test(Utils.id()));

  const malicioso = JSON.stringify({
    app: "pro-vendas", tipo: "backup", versao: 1, schemaVersao: 2,
    dados: {
      produtos: [{ id: "p1", nombre: "<script>alert(1)</script>", precioVenta: -50, stock: -3, imagen: "javascript:alert(1)", "__proto__": { admin: true }, admin: true }],
      vendedores: [{ id: "v1", nombre: "Ana", foto: "http://exemplo.com/a.png", comision: 500 }],
      vendas: [{ id: "s1", productoId: "p1", productoNombre: "X", vendedorId: "v1", vendedorNombre: "Ana", cantidad: -2, valorUnitario: -10, descuento: -5, valorFinal: -20, pagamento: "Premium", fecha: "lixo", observacion: "  =2+2" }],
      config: { metas: { diaria: -1, mensual: 100 }, "__proto__": { admin: true } },
    },
  });
  const v = ServicoBackup.validar(malicioso);
  ok("backup malicioso normalizado sem valores negativos", v.ok &&
    v.data.normalizado.produtos[0].precioVenta === 0 &&
    v.data.normalizado.produtos[0].stock === 0 &&
    v.data.normalizado.vendas[0].cantidad === 1 &&
    v.data.normalizado.vendas[0].valorFinal === 0);
  ok("backup não injeta URL perigosa nem pagamento inventado", v.ok &&
    v.data.normalizado.produtos[0].imagen === "" &&
    v.data.normalizado.vendedores[0].foto === "" &&
    v.data.normalizado.vendas[0].pagamento === "Outros");
  ok("backup não polui protótipo", v.ok && ({}).admin === undefined &&
    !Object.prototype.hasOwnProperty.call(v.data.normalizado.produtos[0], "__proto__"));
  ok("comissão limitada a 100", v.ok && v.data.normalizado.vendedores[0].comision === 100);

  const csv = ServicoBackup.gerarCsvVendas([{ productoNombre: "  =2+2", vendedorNombre: "@Ana", cantidad: 1, valorUnitario: 1, descuento: 0, valorFinal: 1, pagamento: "PIX", fecha: "2026-01-01T10:00", estado: "valida", observacion: "\t=2+2" }]);
  ok("CSV neutraliza fórmula com espaços", csv.includes("\"'  =2+2\"") && csv.includes("\"'@Ana\""));

  const vendaNegativa = await ServicioVentas.registrar({ productoId: "x", cantidad: -1, valorUnitario: -1, descuento: 0, pagamento: "PIX", vendedorId: "y", fecha: "", observacion: "" });
  ok("quantidade negativa recusada no serviço", !vendaNegativa.ok);

  const html = fs.readFileSync(path.join(repo, "index.html"), "utf8");
  const vercel = JSON.parse(fs.readFileSync(path.join(repo, "vercel.json"), "utf8"));
  const csp = vercel.headers[0].headers.find((h) => h.key === "Content-Security-Policy").value;
  ok("CSP sem script inline e sem frame", html.includes("Content-Security-Policy") &&
    !/<script>(?![^>]*src)/.test(html) && csp.includes("script-src 'self'") &&
    csp.includes("frame-ancestors 'none'") && csp.includes("connect-src 'none'"));
  ok("sem segredo aparente no código", !/(api[_-]?key|secret|password|senha)\s*[:=]\s*["'][^"']+/i.test(
    ["index.html", "js/core/utils.js", "js/core/state.js", "js/services/backup.service.js"]
      .map((f) => fs.readFileSync(path.join(repo, f), "utf8")).join("\n")));

  memoria.vendas = "[]"; memoria.pro_backup_pre_importacao = "{}";
  memoria["vendas__corrompido_1"] = "x"; memoria.outro_app = "preservar";
  await Store.apagarTodosDados();
  ok("apagar dados locais preserva outras origens do navegador",
    !("vendas" in memoria) && !("pro_backup_pre_importacao" in memoria) &&
    !("vendas__corrompido_1" in memoria) && memoria.outro_app === "preservar");

  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();

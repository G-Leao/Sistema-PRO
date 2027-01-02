/* ============================================================
   UTILIDADES — helpers puros, sem dependência de UI, serviços
   ou persistência.
   ============================================================ */

const FORMAS_PAGAMENTO = ["Dinheiro", "PIX", "Débito", "Crédito", "Outros"];

/* Limites de validação. O backend futuro deve aplicar os mesmos (ou
   mais restritivos): a validação do navegador nunca é confiável. */
const LIMITES = {
  nome: 120,
  texto: 60,
  observacao: 200,
  url: 500,
  valorMax: 1e9,
  quantidadeMax: 1e6,
  estoqueMax: 1e9,
};

/* Envelope padrão de resposta dos serviços (mesmo formato previsto
   para a futura API REST):
     sucesso: { ok: true,  data: {...} }
     erro:    { ok: false, error: { code, message, fields? } } */
const Resultado = {
  ok(data) {
    return { ok: true, data: data === undefined ? null : data };
  },
  erro(codigo, mensagem, campos) {
    return { ok: false, error: { code: codigo, message: mensagem, fields: campos || null } };
  },
};

const Utils = {
  id() {
    const c = typeof globalThis !== "undefined" ? globalThis.crypto : null;
    if (c && typeof c.randomUUID === "function") return "id_" + c.randomUUID();
    if (c && typeof c.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      c.getRandomValues(bytes);
      return "id_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    return "id_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 14);
  },

  clonar(obj) {
    return typeof structuredClone === "function"
      ? structuredClone(obj)
      : JSON.parse(JSON.stringify(obj));
  },

  /* ==== Formatação (apresentação em pt-BR; os dados internos não mudam) ==== */

  moneda(n) {
    const num = Number(n) || 0;
    return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  },

  moedaCompacta(n) {
    const num = Number(n) || 0;
    try {
      return new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(num);
    } catch (e) {
      return Utils.moneda(num);
    }
  },

  numero(n, casas) {
    return (Number(n) || 0).toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: casas === undefined ? 2 : casas,
    });
  },

  percentual(n, casas) {
    return Utils.numero(n, casas === undefined ? 0 : casas) + "%";
  },

  /* Valor numérico -> texto de campo de formulário ("1234,5") */
  numeroParaCampo(n) {
    if (n === null || n === undefined || n === "" || isNaN(Number(n))) return "";
    return String(n).replace(".", ",");
  },

  /* Máscara de moeda enquanto digita: só os dígitos contam e os
     dois últimos são os centavos ("123456" -> "1.234,56").
     O valor interno continua numérico via parsearNumero. */
  mascaraMoeda(texto) {
    const digitos = String(texto === null || texto === undefined ? "" : texto)
      .replace(/\D/g, "")
      .replace(/^0+(?=\d)/, "");
    if (!digitos) return "";
    const centavos = digitos.padStart(3, "0");
    const inteiro = centavos.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${inteiro},${centavos.slice(-2)}`;
  },

  /* Valor numérico -> campo de moeda já mascarado ("1.234,50") */
  moedaParaCampo(n) {
    if (n === null || n === undefined || n === "" || isNaN(Number(n))) return "";
    return Utils.mascaraMoeda(String(Math.round(Math.abs(Number(n)) * 100)));
  },

  /* Atalhos de teclado (regra pura, testável): devolve a ação ou
     null. Nunca dispara digitando em campo nem com modal aberto. */
  atalhoAcao(tecla, contexto) {
    const ctx = contexto || {};
    if (ctx.editando || ctx.modalAberto || ctx.comModificador) return null;
    const k = String(tecla || "");
    if (k === "n" || k === "N") return "nova-venda";
    if (k === "/") return "buscar";
    const telas = ["dashboard", "vendas", "historico", "produtos", "vendedores"];
    if (/^[1-5]$/.test(k)) return `tela:${telas[Number(k) - 1]}`;
    return null;
  },

  redondear(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  },

  /* Aceita "1.234,56", "1234,56", "1234.56", "1,5"…
     Pontos agrupando milhares ("1.234", "12.345.678") são tratados
     como separador de milhar, como no pt-BR. */
  parsearNumero(v) {
    if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
    if (v === null || v === undefined || v === "") return NaN;
    let s = String(v).trim().replace(/[^\d.,-]/g, "");
    if (!s) return NaN;
    const ultimaComa = s.lastIndexOf(",");
    const ultimoPunto = s.lastIndexOf(".");
    if (ultimaComa > -1 && ultimoPunto > -1) {
      if (ultimaComa > ultimoPunto) s = s.replace(/\./g, "").replace(/,/g, ".");
      else s = s.replace(/,/g, "");
    } else if (ultimaComa > -1) {
      const restante = s.length - ultimaComa - 1;
      if (restante > 0 && restante <= 2) s = s.replace(/,/g, ".");
      else s = s.replace(/,/g, "");
    } else if (ultimoPunto > -1 && /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, "");
    }
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : NaN;
  },

  /* ==== Segurança ==== */

  esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  /* Só aceita HTTPS ou imagem raster data:. HTTP expõe a requisição,
     SVG pode carregar script e esquemas como javascript: são recusados. */
  urlSegura(url) {
    const u = String(url || "").trim();
    if (!u || u.length > LIMITES.url) return "";
    if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return u;
    if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(u)) return u;
    return "";
  },

  iniciais(nome) {
    const partes = String(nome || "").trim().split(/\s+/).filter(Boolean);
    if (!partes.length) return "?";
    const a = partes[0].charAt(0);
    const b = partes.length > 1 ? partes[partes.length - 1].charAt(0) : "";
    return (a + b).toUpperCase();
  },

  /* ==== Datas: armazenadas como "YYYY-MM-DDTHH:mm" (hora local) ==== */

  dmaAISO(dma) {
    // "26/09/2026" -> "2026-09-26T00:00"
    const partes = String(dma || "").trim().split("/");
    if (partes.length !== 3) return null;
    const p = (n) => String(n).padStart(2, "0");
    return `${partes[2]}-${p(partes[1])}-${p(partes[0])}T00:00`;
  },

  ahora() {
    const f = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${f.getFullYear()}-${p(f.getMonth() + 1)}-${p(f.getDate())}T${p(f.getHours())}:${p(f.getMinutes())}`;
  },

  conZona(iso) {
    if (!iso) return null;
    const f = new Date(iso);
    return isNaN(f.getTime()) ? null : f;
  },

  /* Valida "YYYY-MM-DD" ou "YYYY-MM-DDTHH:mm" e devolve a forma completa */
  normalizarFecha(texto) {
    const s = String(texto || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(s)) return null;
    const completa = s.length === 10 ? s + "T00:00" : s;
    return Utils.conZona(completa) ? completa : null;
  },

  claveDia(iso) {
    return iso ? String(iso).slice(0, 10) : "";
  },

  claveMes(iso) {
    return iso ? String(iso).slice(0, 7) : "";
  },

  hoyDia() {
    return Utils.claveDia(Utils.ahora());
  },

  /* Chave "YYYY-MM-DD" de hoje deslocada em N dias */
  diaRelativo(deslocamento) {
    const h = new Date();
    const d = new Date(h.getFullYear(), h.getMonth(), h.getDate() + deslocamento);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  },

  mesActual(iso) {
    const f = Utils.conZona(iso) || new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${f.getFullYear()}-${p(f.getMonth() + 1)}`;
  },

  primoDiaMes(iso) {
    const f = Utils.conZona(iso) || new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${f.getFullYear()}-${p(f.getMonth() + 1)}-01`;
  },

  /* Apresentação: DD/MM/AAAA */
  fmtFecha(iso) {
    const f = Utils.conZona(iso);
    if (!f) return "—";
    const p = (n) => String(n).padStart(2, "0");
    return `${p(f.getDate())}/${p(f.getMonth() + 1)}/${f.getFullYear()}`;
  },

  fmtFechaHora(iso) {
    const f = Utils.conZona(iso);
    if (!f) return "—";
    const p = (n) => String(n).padStart(2, "0");
    return `${Utils.fmtFecha(iso)} ${p(f.getHours())}:${p(f.getMinutes())}`;
  },
};

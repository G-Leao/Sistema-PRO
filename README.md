# PRO VENDAS

### Gestão comercial no navegador: vendas, produtos, estoque, vendedores e metas.

<p align="center">
  <img src="https://img.shields.io/badge/HTML5-CSS3-JavaScript-151515?style=for-the-badge" alt="HTML5, CSS3 e JavaScript puro" />
  <img src="https://img.shields.io/badge/SEM_BUILD-SEM_DEPEND%C3%8ANCIAS-00C853?style=for-the-badge" alt="Sem build e sem dependências" />
  <img src="https://img.shields.io/badge/PERSIST%C3%8ANCIA-localStorage-2563EB?style=for-the-badge" alt="Persistência em localStorage" />
</p>

<p align="center">
  Um sistema de gestão comercial que roda inteiro no navegador,
  <br />
  sem servidor, sem instalação e sem conta.
</p>

<p align="center"><a href="https://sistemapro.vercel.app/"><strong>Abrir a demonstração</strong></a></p>

---

## Sobre o projeto

O **Pro Vendas** (repositório `Sistema-PRO`) é uma aplicação web de gestão
comercial para registrar vendas e acompanhar o negócio: catálogo de produtos
com controle de estoque, equipe de vendedores com comissões e metas, histórico
de vendas com filtros e um dashboard com indicadores e gráficos.

Ele é **100% front-end**: HTML, CSS e JavaScript puros, sem framework, sem
etapa de build e sem dependências externas em tempo de execução (os gráficos
são SVG gerados pelo próprio código e os ícones são um sprite SVG inline). Os
dados ficam salvos no **`localStorage` do navegador**, no dispositivo de quem
usa.

A arquitetura já foi preparada para uma evolução futura para SaaS, camadas
separadas, serviços assíncronos com envelope de resposta no formato de uma API
REST e uma única porta de acesso a dados, mas, hoje, **não há backend, API ou
autenticação**. O plano e os contratos conceituais estão documentados em
[`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

A identidade visual segue o azul do portfólio do autor (azul-marinho profundo
com gradiente ciano→índigo) com assinaturas próprias de balcão: carimbo
**REGISTRADO** ao registrar uma venda, fita do caixa na barra lateral com as
vendas do dia, costura de encadernação, cabeçalho de folha escrito à mão,
virada de folha ao trocar de tela, selo nos avatares e marca d'água no
dashboard.

## Privacidade e segurança

Os dados ficam somente no navegador, sem conta, cookies, publicidade ou
envio para servidor. O comportamento completo está em
[`docs/PRIVACIDADE.md`](docs/PRIVACIDADE.md) e o modelo de segurança, com
resposta a incidentes, em [`docs/SEGURANCA.md`](docs/SEGURANCA.md). Quem usa o
mesmo perfil do navegador tem acesso aos dados locais; a exclusão completa
está no botão **Apagar dados locais**.

## Funcionalidades

São cinco telas, em português e com valores em reais (pt-BR):

### Dashboard
- Indicadores de faturamento (dia e mês, com comparação com o período
  anterior), número de vendas, ticket médio e destaques (produto mais vendido
  e melhor vendedor).
- **Metas de faturamento diária e mensal** editáveis, com barra de progresso,
  percentual atingido (sem truncar em 100%) e valor restante.
- Gráficos em SVG com tooltip: faturamento por dia (últimos 14 dias),
  faturamento mensal (últimos 12 meses), formas de pagamento e produtos mais
  vendidos, além do ranking de vendedores por faturamento.
- Só vendas **válidas** entram nas métricas; vendas anuladas ficam fora.

### Vendas
- Registro de venda com produto, quantidade, valor unitário (sugerido a partir
  do preço do produto, editável), desconto, forma de pagamento (Dinheiro, PIX,
  Débito, Crédito ou Outros), vendedor, data/hora e observações.
- Cálculo ao vivo: `quantidade × valor unitário − desconto = valor final`,
  com resumo financeiro, comissão estimada do vendedor e **máscara de moeda**
  nos campos de valor.
- **Alerta de margem negativa**: venda com valor final abaixo do custo total
  do produto (incluindo desconto que fura o custo) avisa no resumo e pede
  confirmação antes de registrar, sem bloquear promoção ou queima de
  estoque legítima.
- Validações: estoque insuficiente bloqueia a venda e desconto maior que o
  valor bruto é rejeitado.
- A venda **baixa o estoque** do produto (quando ele tem controle de estoque),
  a tela lista as últimas vendas registradas e o **carimbo REGISTRADO** bate
  na tela a cada registro.

### Histórico
- Todas as vendas em tabela paginada, com busca por produto, vendedor ou
  observação e filtros por período, vendedor, produto, pagamento e situação
  (válida/anulada), além de ordenação por data, valor ou produto.
- Ações por venda: ver detalhes, editar, **anular e revalidar** (com devolução
  e nova baixa de estoque, respectivamente), excluir (também devolve o
  estoque) e **imprimir recibo**: cupom limpo via `window.print()` com CSS
  `@media print` dedicado (venda anulada sai marcada como ANULADA). Editar uma
  venda anulada não mexe no estoque.
- **Exportar em CSV** todas as vendas dos filtros ativos (não só a página
  exibida), em formato que abre limpo em planilha.
- Exclusão de todas as vendas, com confirmação, e **Desfazer** pelo toast
  nas exclusões e na anulação, com reversão de estoque.

### Produtos
- Catálogo com nome, SKU (único entre produtos não arquivados), marca,
  categoria, preço de custo, preço de venda, margem calculada, estoque,
  estoque mínimo, imagem por link e situação ativo/inativo.
- Busca por nome, SKU ou marca e filtros por categoria e situação (estoque OK,
  baixo, sem estoque, sem controle, inativos, arquivados), com aviso de
  estoque baixo.
- Estoque vazio significa **sem controle**: o produto vende sem baixar estoque.
  Produtos inativos não aparecem para novas vendas.
- **Arquivar (soft delete)**: tirar um produto do catálogo não apaga o
  registro nem as vendas históricas; ele sai das novas vendas, continua nos
  filtros do histórico e pode ser restaurado a qualquer momento.

### Vendedores
- Cadastro com nome, cargo, percentual de comissão, meta mensal e foto por link.
- Desempenho por vendedor: total vendido, número de vendas, ticket médio,
  comissão acumulada e progresso da meta mensal, com pódio/ranking da equipe.
- **Comissões por período**: painel com período selecionável (mês atual, mês
  anterior, últimos 30 dias, todo o histórico ou datas personalizadas),
  faturamento, taxa e comissão acumulada por vendedor, com total do período.
  Só vendas válidas contam.
- **Arquivar (soft delete)**: tirar um vendedor da equipe não apaga as vendas
  dele, faturamento, comissões e estoque já baixado permanecem íntegros. O
  arquivado sai das novas vendas e do ranking, continua no histórico e no
  relatório de comissões do período em que vendeu, e pode ser restaurado.

### Dados, demonstração e interface
- **Backup em JSON**: exportar todos os dados locais para arquivo e importar
  com validação completa do esquema antes de substituir qualquer dado (arquivo
  inválido não toca nos dados atuais; a importação guarda uma cópia
  pré-importação). A barra lateral avisa quando nunca houve backup ou quando o
  último foi há mais de 7 dias.
- **Demonstração**: botão "Restaurar demo" carrega dados fictícios realistas
  (8 produtos, 4 vendedores e cerca de 40 vendas dos últimos 21 dias, marcados
  como demo) para conhecer o sistema sem cadastrar nada, com confirmação
  antes de substituir dados existentes.
- **Atalhos de teclado**: `N` nova venda, `/` buscar, `1`, `5` trocar de tela
  (não disparam dentro de campos ou modais). Estados vazios com ação e
  **bottom nav** no celular.
- **Tema claro e escuro**, com preferência salva e respeito ao
  `prefers-color-scheme` na primeira visita, sem "flash" na carga, e respeito
  a `prefers-reduced-motion`.
- Layout responsivo (desktop, tablet e celular, com menu lateral recolhível) e
  cuidados de acessibilidade: link "Ir para o conteúdo", foco visível e preso
  nos modais, `aria-current` na navegação, modais com `Esc` para fechar e
  regiões `aria-live` para feedback.
- Números digitados no formato pt-BR (`1.250,50`) são interpretados
  corretamente e exibidos como moeda brasileira.
- **Migração de dados legados**: registros de versões antigas (produtos e
  vendedores como texto solto, vendas com valor/data em formato antigo, meta
  única) são convertidos sem perda, com backup bruto criado antes da primeira
  migração (`pro_backup_pre_v2`). Dados salvos por versões anteriores, 
  inclusive backups antigos, sem campos novos como o de arquivamento, 
  continuam válidos.
- **Integridade da persistência**: cada alteração passa por
  snapshot → mutação → gravação, com rollback se a gravação falhar; JSON
  corrompido é preservado em cópia (`<chave>__corrompido_<timestamp>`) em vez
  de ser sobrescrito em silêncio; alterações feitas em outra aba são detectadas
  e recarregadas. Se o navegador bloquear o armazenamento, a interface avisa
  que os dados não serão salvos.
- Proteção contra XSS: conteúdo do usuário é escapado, ações usam
  `data-*` com delegação de eventos (sem `onclick` com dados interpolados) e
  URLs de imagem/foto só aceitam `http(s)` ou `data:image`.

## Como funciona

Sem módulos ES e sem `fetch` de arquivos locais: o `index.html` carrega
scripts clássicos em ordem, núcleo, serviços, interface e inicialização, e
toda a regra de negócio vive nos serviços, fora da interface.

| Camada | Arquivos | Responsabilidade |
|---|---|---|
| Interface | `index.html`, `css/`, `js/ui/*` | Renderização e eventos (`data-acao`), sem regra de negócio |
| Regras | `js/services/*` | Validação, cálculo de venda, estoque, margem, comissões, métricas, backup e demo; funções assíncronas que devolvem `{ ok, data }` ou `{ ok: false, error }` |
| Estado | `js/core/state.js` | Dados em memória, migração de legados e `State.executar()` (snapshot → mutação → persistência → rollback) |
| Persistência | `js/core/store.js` | Única porta de acesso a dados (`Store` + adaptador de `localStorage`), pronta para trocar por um adaptador de API REST |
| Utilidades | `js/core/utils.js` | Formatação pt-BR, parsing de números, máscara de moeda, datas, escape e validação de URLs |

As chaves do `localStorage` são `vendas`, `vendedores`, `produtos` e `config`
(metas), além de `pro_tema` (preferência do dispositivo) e das cópias de
segurança da migração e da importação. Nenhum arquivo fora de `store.js`
acessa o `localStorage`, a única exceção é o script de tema no `<head>` do
`index.html`, para aplicar o tema salvo antes da primeira pintura.

## Stack

- **HTML5**: página única com as cinco telas e os modais
- **CSS3 puro**: design system em `css/index.css`, com tokens em variáveis
  CSS e os dois temas completos (escuro: azul-marinho + ciano; claro: branco
  + azul)
- **JavaScript puro**: sem framework, sem build, sem dependências em tempo de
  execução; gráficos em SVG gerados pelo próprio código
- **localStorage**: persistência local no navegador
- **Node**: apenas nos testes funcionais e no CI (não é dependência da
  aplicação); **Playwright** apenas nos testes E2E

## Estrutura

```text
Sistema-PRO/
├── index.html                  # As cinco telas, modais e sprite de ícones
├── css/
│   └── index.css               # Design system, temas e CSS de impressão do recibo
├── js/
│   ├── core/
│   │   ├── utils.js            # Formatação, parsing, máscara, datas e segurança
│   │   ├── store.js            # Persistência (localStorage) atrás de adaptador
│   │   └── state.js            # Estado em memória, migração e rollback
│   ├── services/
│   │   ├── metricas.service.js     # Indicadores, metas, rankings e comissões
│   │   ├── productos.service.js    # Regras de produtos, estoque e arquivamento
│   │   ├── vendedores.service.js   # Regras de vendedores e arquivamento
│   │   ├── ventas.service.js       # Registro, edição, anulação, margem e recibo
│   │   ├── backup.service.js       # Backup JSON e exportação CSV
│   │   └── demo.service.js         # Seed de demonstração
│   ├── ui/
│   │   ├── ui.js               # Componentes, delegação de eventos e carimbo
│   │   ├── dashboard.js        # Indicadores, metas e gráficos
│   │   ├── vendas.js           # Formulário de venda
│   │   ├── historico.js        # Tabela, filtros, ações e recibo
│   │   ├── productos.js        # Tela de produtos
│   │   ├── vendedores.js       # Tela de vendedores e comissões
│   │   ├── backup.js           # Exportar/importar e aviso de backup
│   │   └── demo.js             # Restaurar demonstração
│   └── app.js                  # Navegação e inicialização
├── docs/
│   └── ARQUITETURA.md          # Arquitetura atual e preparação para SaaS
├── tests/
│   ├── funcional.test.js       # Testes funcionais em Node (sem navegador)
│   └── e2e.test.js             # Testes de ponta a ponta com Playwright
└── package.json                # Scripts de teste (app sem dependências)
```

Os identificadores internos misturam espanhol e português (`ServicioVentas`,
`fecha`, `cantidad`…), mantidos por compatibilidade com os dados já salvos, 
a renomeação está prevista para junto da migração de modelo, conforme
[`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

## Como rodar

Não há nada para instalar nem compilar. Clone e abra o `index.html`:

```bash
git clone https://github.com/G-Leao/Sistema-PRO.git
cd Sistema-PRO
# abra o index.html no navegador (duplo clique funciona)
```

Servir a pasta com um servidor estático também funciona, se preferir:

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

Não há variáveis de ambiente nem chaves de API, e a aplicação não precisa de
internet para funcionar. Atenção: como os dados vivem no `localStorage`,
**cada navegador/dispositivo tem os seus próprios dados**: abrir pelo arquivo
(`file://`) e pelo servidor local são contextos diferentes, com dados
separados. Limpar os dados do navegador apaga os registros, use o backup em
JSON da barra lateral para guardar uma cópia.

## Testes

A suíte funcional em `tests/funcional.test.js` roda em Node puro, sem
navegador: carrega o núcleo e os serviços com `localStorage` simulado e cobre
backup/importação/CSV, seed de demonstração, desfazer exclusões com estoque,
atalhos, máscara de moeda, arquivamento (soft delete) preservando o histórico,
alerta de margem negativa, comissão por período e dados do recibo.

```bash
npm test          # testes funcionais (Node)
npm run check     # node --check em todos os arquivos JS
```

Os dois comandos acima são os mesmos que um CI rodaria a cada push e pull
request (sintaxe de todos os JS + suíte funcional, sem navegador).

Os testes de ponta a ponta em `tests/e2e.test.js` usam Playwright: abrem o
`index.html` via `file://` em Chromium e exercitam os fluxos principais, 
migração de dados legados, tema, cadastro/edição de produtos e vendedores,
registro de venda com baixa de estoque, bloqueios (estoque insuficiente,
desconto maior que o bruto, SKU duplicado), filtros do histórico,
anulação/revalidação/exclusão com devolução de estoque, metas e comissões,
arquivamento preservando o histórico, proteção contra XSS, JSON corrompido e
responsividade em quatro larguras de tela. Eles rodam localmente (o Playwright
é devDependency, não dependência da aplicação):

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

## Status e limitações

**Funcional como aplicação local de navegador**, com demonstração pública em [sistemapro.vercel.app](https://sistemapro.vercel.app/).

Limitações honestas do estado atual, documentadas em
[`docs/ARQUITETURA.md`](docs/ARQUITETURA.md):

- **Sem backend, API, autenticação ou multiempresa.** Tudo isso é contrato
  conceitual para a evolução a SaaS; nenhum endpoint existe ou é simulado.
- Os dados ficam **só neste navegador**: sem sincronização entre dispositivos
  e sem compartilhamento entre usuários. O backup é manual (exportar/importar
  JSON), sem cópia automática.
- IDs são gerados no cliente, datas são locais sem fuso e valores são números
  em reais (a evolução prevê UUID do servidor, timestamps UTC e centavos
  inteiros ou `DECIMAL`).
- Busca, filtros e paginação do histórico acontecem em memória, no cliente.

## Documentação

- [Arquitetura e preparação para SaaS](docs/ARQUITETURA.md): camadas, chaves
  do `localStorage`, como trocar a persistência local por uma API REST,
  contratos conceituais, segurança e pendências para o backend.

## Autor

**Gustavo Leão Mota**: [github.com/G-Leao](https://github.com/G-Leao)

---

<p align="center">
  <strong>PRO VENDAS: GESTÃO COMERCIAL DIRETO NO NAVEGADOR.</strong>
</p>

# Segurança e resposta a incidentes

## Modelo atual

Aplicação estática, sem backend, autenticação, API, banco remoto, pagamento ou
IA. A fronteira de segurança é o navegador e o dispositivo: quem tem acesso ao
perfil do navegador tem acesso aos dados locais. Por isso não existe proteção
contra outro usuário do mesmo perfil, e o sistema não deve ser apresentado
como multiusuário seguro.

Proteções implementadas: Content-Security-Policy sem script inline, cabeçalhos
de segurança na hospedagem, escape de texto renderizado, eventos delegados sem
`onclick` com dados interpolados, imagens apenas HTTPS ou raster `data:`,
validação e limites na interface, nos serviços e na importação de backup,
neutralização de fórmulas em CSV, identificadores com fonte criptográfica do
navegador quando disponível e exclusão completa dos dados locais.

## Incidente

Se houver suspeita de acesso indevido ao dispositivo, arquivo de backup
exposto ou página alterada: desconecte o dispositivo, preserve o arquivo e as
evidências, troque senhas de contas acessadas no mesmo perfil, apague os dados
locais se necessário, restaure apenas backup de origem confiável e registre
data, alcance e medidas tomadas. Se dados pessoais de terceiros forem
afetados, a empresa responsável avalia comunicação a titulares e à ANPD com
apoio jurídico. Vulnerabilidades do código podem ser relatadas ao mantenedor
pelo GitHub, sem publicar dados reais no relato.

## Dependências e revisão

Não há dependências de execução. Playwright é apenas dependência de
desenvolvimento para testes de navegador. Antes de publicar, execute
`npm run check`, `npm test` e, com Playwright instalado, `npm run test:e2e`.

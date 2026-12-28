# Angulus: protótipo do site

Site público + painel de administração em um único Cloudflare Worker, com banco D1 (SQLite).

## Rodar no seu computador
Precisa do Node.js 22 ou mais novo.

    npm install
    cp .dev.vars.example .dev.vars      (no Windows: copy .dev.vars.example .dev.vars)
    npm run banco:local          (rode de novo sempre que receber uma versão nova)
    npm run dev

- Site: http://localhost:8787
- Painel: http://admin.localhost:8787 (use Chrome, Edge ou Firefox)

`npm test` confere o login e as rotas (com o `npm run dev` ligado; no Windows, rode no Git Bash).

## Pastas
- `src/index.js`     porta de entrada: decide entre site e painel
- `src/seguranca.js` quem pode entrar no painel
- `src/publico.js`   páginas do site
- `src/admin.js`     painel
- `migrations/`      tabelas do banco e conteúdo de exemplo
- `public/`          estilo

## Colocar no ar
1. Registre o domínio e adicione-o à Cloudflare.
2. `npx wrangler login`
3. `npx wrangler d1 create angulus` e cole o `database_id` em `wrangler.jsonc`.
4. Rode `npm run banco:producao`. O conteúdo de exemplo pode ser apagado depois pelo painel.
5. Em `wrangler.jsonc`, descomente `routes` com o domínio do site e o endereço do painel.
   Atenção: com `routes` ativo, o painel local deixa de abrir. Para testar no computador, comente de novo.
6. Em Zero Trust > Access controls > Applications, crie um aplicativo para o endereço do painel,
   permitindo SOMENTE o seu e-mail. Copie o "Application Audience (AUD) Tag".
   Faça isso antes do passo 8.
7. Cadastre as configurações (o comando pergunta o valor de cada uma):

       npx wrangler secret put ADMIN_HOST          (ex.: nome-do-painel.seudominio.com.br)
       npx wrangler secret put ACCESS_TEAM_DOMAIN  (ex.: https://seutime.cloudflareaccess.com)
       npx wrangler secret put ACCESS_AUD
       npx wrangler secret put ADMIN_EMAILS        (seu e-mail)

   NUNCA cadastre DEV_ADMIN em produção.
8. `npm run publicar`
9. Teste: seudominio.com.br/admin deve mostrar "Página não encontrada".

## Segurança: o que está feito
- Fora do endereço do painel, ou sem login válido, as rotas do painel respondem 404.
- O Worker confere a assinatura do login e o e-mail, além do bloqueio do Access.
- Endereços *.workers.dev e de prévia desligados.
- Consultas com parâmetros, textos escapados, proteção contra CSRF, cabeçalhos de segurança.

## O que "esconder o subdomínio" NÃO faz
Subdomínios com certificado aparecem em registros públicos de certificados. Um nome difícil de
adivinhar só reduz tentativas automáticas. Quem protege é o login.

## Falta fazer
- Ativar verificação em duas etapas na conta Cloudflare, no e-mail e no GitHub.
- Guardar o código em repositório privado.
- Cópia do banco: `npx wrangler d1 export angulus --remote --output=copia.sql`
- Escrever a política de privacidade (LGPD) e os textos definitivos.
- Limite de requisições (WAF > Rate limiting) no painel da Cloudflare.
- Imagens nos artigos e produtos (ainda não há envio de imagens).

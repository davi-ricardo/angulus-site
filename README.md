# Angulus

Plataforma editorial independente e curadoria de tecnologia, ciência, cultura digital e ofertas — *"Diferentes perspectivas. Novas descobertas."*

### Sub-marcas
- **TECH** — Tecnologia, software livre, Linux, IA e infraestrutura
- **DEALS** — Curadoria de produtos e ofertas com links de afiliados
- **CULTURE** — Cultura digital e análises
- **SCIENCE** — Divulgação científica e descobertas

### Identidade Visual
- Grafite: `#101820`
- Azul profundo: `#233F63`
- Off-white: `#F3F1EB`
- Cinza azulado: `#A7B2C0` / `#8BA6C5`

### Fluxo de Tráfego
```text
Usuário → Cloudflare Edge (HTTPS/DNS) → Cloudflare Tunnel (angulus-vps) → 127.0.0.1:3010 → Container angulus-site
```

Site + painel em Node, com banco SQLite. Roda em Docker na sua VPS, atrás do Cloudflare Tunnel.

## No seu computador
Precisa do Node.js 22.13 ou mais novo (recomendado: 24).

    npm install
    npm run preparar     cria o .env e mostra o código de configuração
    npm run dev

- Site: http://localhost:8787
- Painel: http://admin.localhost:8787
- `npm test` roda os testes de segurança em um banco temporário.

O banco fica na pasta `dados/` e é atualizado sozinho quando o site inicia.

## Na VPS

### 1. Antes
- Gire o token do túnel (Cloudflare > Redes > Túneis > angulus-vps) e recrie o `cloudflared-angulus`.
- Copie o projeto (sem `node_modules`, `.env` e `dados`) para `/opt/angulus-site`.

### 2. Segredos
    cd /opt/angulus-site
    cp .env.exemplo .env && chmod 600 .env
    openssl rand -hex 32     (vai em SEGREDO)
    openssl rand -hex 8      (vai em SETUP_TOKEN)
    nano .env

Não use os valores do seu computador. Se o SEGREDO mudar depois, nenhuma senha funciona mais.

### 3. Rota do painel
No túnel `angulus-vps`, publique um aplicativo com o mesmo nome do ADMIN_HOST apontando para
`http://127.0.0.1:3010`. O site em si não precisa de mudança na Cloudflare.

### 4. Testar antes de trocar (o "Em breve" continua no ar)
    docker compose build

### 5. Trocar
    docker stop angulus-holding
    docker compose up -d
    curl -I -H "Host: anguluslab.com.br" http://127.0.0.1:3010

Crie a conta do dono na hora em https://SEU-ADMIN_HOST/configurar. Depois apague a linha
SETUP_TOKEN do `.env` e rode `docker compose up -d`.

Para voltar ao "Em breve":  `docker compose down && docker start angulus-holding`
Quando estiver tudo certo:  `docker rm angulus-holding`

O banco da VPS começa sem artigos e produtos de exemplo. O conteúdo do seu computador não vai junto.

### 6. Depois: BunkerWeb
    docker compose down
    docker compose -f docker-compose.waf.yml up -d --build
    docker compose -f docker-compose.waf.yml logs -f bw-scheduler

A primeira subida demora alguns minutos. Teste o site, o login e salvar um artigo.
Se algo quebrar: `docker compose -f docker-compose.waf.yml down && docker compose up -d`.
Use sempre o mesmo `-f` nos comandos enquanto o WAF estiver ativo.
Depois de alguns dias sem alarme falso, troque MODSECURITY_SEC_RULE_ENGINE para "On".

## Atualizar o site
    docker compose up -d --build          (com WAF, acrescente -f docker-compose.waf.yml)

## Cópia do banco
    docker compose exec angulus-site node scripts/copia.mjs
    docker compose cp angulus-site:/app/dados ./copias

A cópia tem dados das contas: guarde com cuidado e leve uma para fora da VPS.
Nunca use `docker compose down -v`: isso apaga o banco.

## Painel
- Editor visual: o site na tela, ✎ em cada parte, prévia enquanto digita e setas para mover blocos.
- Artigos, Ferramentas, Produtos, Grupos: conteúdo. Os links de afiliado ficam em Produtos.
- Aparência: cores dos dois temas, cartões, blocos da página inicial, rodapé e redes.
- Equipe (só o dono): convida pessoas, marca o que cada uma pode fazer, bloqueia.
- Histórico (só o dono): quem entrou e o que mudou.
- Sem a permissão "Publicar", a pessoa só cria e edita rascunhos.

## Perdeu o acesso de dono
Use um código de reserva. Sem eles, coloque um SETUP_TOKEN novo no `.env`, rode `docker compose up -d` e:

    docker compose exec angulus-site node -e "new (require('node:sqlite').DatabaseSync)('/app/dados/angulus.sqlite').exec(\"DELETE FROM usuarios WHERE papel='dono'\")"

Depois crie outra conta em /configurar.

## Falta fazer
- Verificação em duas etapas nas contas Cloudflare, e-mail, GitHub e no provedor da VPS.
- Política de privacidade (LGPD): o painel guarda nome, e-mail e IP de tentativas de login.
- Agendamento de publicação e histórico de versões dos textos.
- Alertas (Uptime Kuma apontando para /saude).

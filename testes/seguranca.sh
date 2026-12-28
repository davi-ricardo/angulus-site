#!/bin/sh
# Rode com o "npm run dev" ligado em outro terminal.
B=http://127.0.0.1:8787; A=admin.localhost:8787; ok=0; falha=0
t() { esperado=$1; nome=$2; shift 2; r=$(curl -s -o /dev/null -w '%{http_code}' "$@")
  if [ "$r" = "$esperado" ]; then ok=$((ok+1)); echo "OK    $r $nome"; else falha=$((falha+1)); echo "FALHA $r (esperado $esperado) $nome"; fi; }
H="Host: localhost:8787"
t 200 "início"                         -H "$H" $B/
t 200 "artigo"                         -H "$H" $B/artigo/quando-o-linux-vale-a-pena
t 200 "ferramentas"                    -H "$H" "$B/ferramentas?uso=criar"
t 200 "produto"                        -H "$H" $B/produto/exemplo-teclado
t 302 "link de afiliado"               -H "$H" $B/ir/exemplo-teclado
for r in /admin /admin/ /Admin /wp-admin /painel /artigos /produtos/novo /.env /.dev.vars; do
  t 404 "site público não mostra $r"   -H "$H" $B$r; done
t 404 "site público recusa gravação"   -H "$H" -X POST $B/artigos/novo -d titulo=x
t 200 "painel no endereço próprio"     -H "Host: $A" $B/
t 403 "painel recusa outro site"       -H "Host: $A" -H "Origin: https://atacante.example" -X POST $B/artigos/1/apagar -d a=1
t 403 "painel recusa sem origem"       -H "Host: $A" -X POST $B/artigos/1/apagar -d a=1
t 400 "painel valida os campos"        -H "Host: $A" -H "Origin: http://$A" -X POST $B/artigos/novo -d titulo=x
t 404 "tabela inexistente"             -H "Host: $A" $B/sqlite_master
echo "$ok ok, $falha falha(s)"; [ $falha -eq 0 ]

import { html, raw } from 'hono/html'

// Coloque aqui os endereços das suas redes. Enquanto estiver vazio, o link não aparece.
const REDES = { Instagram: '', Telegram: '' }

export const logo = (t) => raw(`<svg width="${t}" height="${t}" viewBox="0 0 200 200" fill="none" aria-hidden="true"><rect x="10" y="10" width="180" height="180" rx="44" fill="#2563D9"/><circle cx="90" cy="110" r="36" stroke="#F3F1EB" stroke-width="22"/><path d="M126 74V157" stroke="#F3F1EB" stroke-width="22" stroke-linecap="round"/><circle cx="142" cy="48" r="13" fill="#F3F1EB"/></svg>`)

const MENU = [['Aprender', '/#aprender'], ['Ferramentas', '/ferramentas'], ['Curadoria', '/curadoria'], ['Cultura digital', '/cultura'], ['Sobre', '/sobre']]
const MENU_PAINEL = [['Artigos', '/artigos'], ['Ferramentas', '/ferramentas'], ['Produtos', '/produtos']]
const links = (lista) => lista.map(([n, u]) => html`<a href="${u}">${n}</a>`)

export const pagina = (titulo, conteudo, { admin = false } = {}) => html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo} · Angulus</title>
${admin ? html`<meta name="robots" content="noindex, nofollow">` : ''}
<link rel="icon" href="/icone.svg" type="image/svg+xml">
<link rel="stylesheet" href="/estilo.css">
<script src="/tema.js"></script>
</head>
<body>
<header class="topo">
  <a class="marca" href="/"><span class="logo">${logo(44)}</span><span>${admin ? 'angulus · painel' : 'angulus'}</span></a>
  <nav class="menu">${links(admin ? MENU_PAINEL : MENU)}</nav>
  <button type="button" class="troca-tema" aria-label="Alternar tema claro e escuro" title="Alternar tema"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg></button>
  <details class="menu-celular">
    <summary aria-label="Abrir menu"><svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg></summary>
    <nav>${links(admin ? MENU_PAINEL : MENU)}</nav>
  </details>
</header>
<main>${conteudo}</main>
${admin ? '' : html`<footer>
  <div><strong>angulus</strong><p>Diferentes perspectivas. Novas descobertas.</p></div>
  <nav>${links(Object.entries(REDES).filter(([, u]) => u))}<a href="/privacidade">Privacidade</a><a href="/transparencia">Transparência</a></nav>
</footer>`}
</body>
</html>`

import { Hono } from 'hono'
import { html } from 'hono/html'
import { pagina, logo } from './layout.js'

export const publico = new Hono()
const AVISO = 'Alguns links são de afiliado: podemos receber comissão. Isso não define o que recomendamos.'
const todos = async (c, sql, ...p) => (await c.env.DB.prepare(sql).bind(...p).all()).results
const um = (c, sql, ...p) => c.env.DB.prepare(sql).bind(...p).first()

const ORDEM = 'ORDER BY criado_em DESC, id DESC'
const cartaoArtigo = (a, i) => html`<a class="cartao post ${i === 1 ? 'azul' : ''}" href="/artigo/${a.slug}"><span class="serie">● ${a.serie}</span><h3>${a.titulo}</h3><p>${a.resumo}</p></a>`
const cartaoProduto = (p) => html`<a class="cartao post" href="/produto/${p.slug}"><span class="serie">● ${p.colecao}</span><h3>${p.nome}</h3><p>${p.para_quem}</p></a>`
const FILTROS = [['', 'Todas'], ['estudar', 'Estudar'], ['trabalhar', 'Trabalhar'], ['criar', 'Criar']]
const filtros = (ativo) => html`<div class="filtros">${FILTROS.map(([v, n]) => html`<a class="${v === ativo ? 'ativo' : ''}" href="${v ? `/ferramentas?uso=${v}` : '/ferramentas'}">${n}</a>`)}</div>`
const ferramenta = (f) => html`<a class="ferramenta" href="${f.url}" rel="noopener noreferrer" target="_blank"><h3>${f.nome}</h3><p>${f.descricao}</p></a>`

publico.get('/', async (c) => {
  const artigos = await todos(c, 'SELECT * FROM artigos WHERE publicado=1 ORDER BY destaque DESC, criado_em DESC, id DESC LIMIT 4')
  const [destaque, ...resto] = artigos
  const ferramentas = await todos(c, 'SELECT * FROM ferramentas WHERE publicado=1 ORDER BY id LIMIT 4')
  const colecoes = await todos(c, 'SELECT colecao FROM produtos WHERE publicado=1 GROUP BY colecao ORDER BY MIN(id) LIMIT 3')
  return c.html(pagina('Tecnologia por outro ângulo', html`
    ${destaque ? html`<section class="destaque"><div>
        <span class="serie">● ${destaque.serie}</span><h1>${destaque.titulo}</h1><p>${destaque.resumo}</p>
        <a class="botao" href="/artigo/${destaque.slug}">Ler o artigo →</a></div>
      <span class="simbolo">${logo(360)}</span></section>` : html`<h1>Em breve.</h1>`}
    <section id="aprender"><h2>Últimas publicações</h2><div class="grade tres inicio">${resto.map(cartaoArtigo)}</div></section>
    <section class="caixa"><div class="cabecalho"><h2>Caixa de Ferramentas</h2>${filtros('')}</div><div class="grade quatro">${ferramentas.map(ferramenta)}</div></section>
    <section class="curadoria"><h2>Curadoria<span class="so-largo"> por necessidade</span></h2><p>${AVISO}</p>
      <div class="grade tres">${colecoes.map((p) => html`<a class="colecao" href="/curadoria?colecao=${encodeURIComponent(p.colecao)}"><h3>${p.colecao}</h3><span>Ver coleção →</span></a>`)}</div></section>`))
})

publico.get('/cultura', async (c) => {
  const lista = await todos(c, `SELECT * FROM artigos WHERE publicado=1 AND serie='Cultura digital' ${ORDEM}`)
  return c.html(pagina('Cultura digital', html`<h1>Cultura digital</h1>${lista.length ? html`<div class="grade tres">${lista.map(cartaoArtigo)}</div>` : html`<p>Em breve.</p>`}`))
})

publico.get('/artigo/:slug', async (c) => {
  const a = await um(c, 'SELECT * FROM artigos WHERE slug=? AND publicado=1', c.req.param('slug'))
  if (!a) return c.notFound()
  return c.html(pagina(a.titulo, html`<article><span class="serie">● ${a.serie}</span><h1>${a.titulo}</h1>
    ${a.corpo.split(/\r?\n\s*\r?\n/).map((p) => html`<p>${p}</p>`)}</article>`))
})

publico.get('/ferramentas', async (c) => {
  const uso = ['estudar', 'trabalhar', 'criar'].includes(c.req.query('uso')) ? c.req.query('uso') : null
  const lista = uso
    ? await todos(c, 'SELECT * FROM ferramentas WHERE publicado=1 AND uso=? ORDER BY nome', uso)
    : await todos(c, 'SELECT * FROM ferramentas WHERE publicado=1 ORDER BY nome')
  return c.html(pagina('Caixa de Ferramentas', html`<div class="cabecalho"><h1>Caixa de Ferramentas</h1>${filtros(uso || '')}</div>
    <div class="grade quatro">${lista.map(ferramenta)}</div>`))
})

publico.get('/curadoria', async (c) => {
  const colecao = c.req.query('colecao')
  const lista = colecao
    ? await todos(c, 'SELECT * FROM produtos WHERE publicado=1 AND colecao=? ORDER BY nome', colecao)
    : await todos(c, 'SELECT * FROM produtos WHERE publicado=1 ORDER BY colecao, nome')
  return c.html(pagina(colecao || 'Curadoria', html`<h1>${colecao || 'Curadoria'}</h1><p class="aviso">${AVISO}</p><div class="grade tres">${lista.map(cartaoProduto)}</div>`))
})

publico.get('/produto/:slug', async (c) => {
  const p = await um(c, 'SELECT * FROM produtos WHERE slug=? AND publicado=1', c.req.param('slug'))
  if (!p) return c.notFound()
  return c.html(pagina(p.nome, html`<article><span class="serie">● ${p.colecao}</span><h1>${p.nome}</h1>
    <p><strong>${p.testado ? 'Testado pelo Angulus.' : 'Pesquisado, ainda não testado.'}</strong></p>
    <h2>Para quem é</h2><p>${p.para_quem}</p><h2>Para quem não é</h2><p>${p.nao_para_quem}</p>
    <h2>Pontos fortes</h2><p>${p.pontos_fortes}</p><h2>Pontos fracos</h2><p>${p.pontos_fracos}</p>
    <p class="aviso">${AVISO}</p>
    <a class="botao" href="/ir/${p.slug}" rel="sponsored nofollow noopener" target="_blank">Ver na ${p.loja} →</a></article>`))
})

// Só redireciona para links cadastrados no banco, nunca para um endereço vindo do visitante.
publico.get('/ir/:slug', async (c) => {
  const p = await um(c, 'SELECT link_afiliado FROM produtos WHERE slug=? AND publicado=1', c.req.param('slug'))
  if (!p || !p.link_afiliado.startsWith('https://')) return c.notFound()
  return c.redirect(p.link_afiliado, 302)
})

const texto = (titulo, paragrafos) => (c) => c.html(pagina(titulo, html`<article><h1>${titulo}</h1>${paragrafos.map((p) => html`<p>${p}</p>`)}</article>`))
publico.get('/sobre', texto('Sobre', ['O Angulus é um projeto independente sobre tecnologia, conhecimento e cultura digital.']))
publico.get('/privacidade', texto('Privacidade', ['RASCUNHO. Antes de publicar, descreva quais dados são coletados, por quê e como pedir a exclusão (LGPD).']))
publico.get('/transparencia', texto('Transparência', [AVISO, 'Informamos em cada produto se ele foi testado ou apenas pesquisado.']))

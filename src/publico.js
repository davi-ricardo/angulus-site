// As páginas do site. As mesmas funções desenham o site e a prévia do editor.
import { Hono } from 'hono'
import { html, raw } from 'hono/html'
import { pagina, logo } from './layout.js'
import { lerConfig, temaCss } from './config.js'
import { pode } from './tela.js'

const FILTROS = [['', 'Todas'], ['estudar', 'Estudar'], ['trabalhar', 'Trabalhar'], ['criar', 'Criar']]
export const USOS = FILTROS.slice(1).map(([v]) => v)

// ctx.previa: está no editor. ctx.sobrepor: dados do formulário ainda não salvos.
export function paginas(c, ctx = {}) {
  const { previa = false, usuario: u, sobrepor } = ctx
  const todos = async (sql, ...p) => (await c.env.DB.prepare(sql).bind(...p).all()).results
  const config = async () => ctx.cfg || lerConfig(c.env)

  // Quem pode ver rascunhos, e quais. No site público: nunca.
  const visivel = (tipo, a = '') => {
    if (!previa || !pode(u, tipo)) return `${a}publicado=1`
    if (tipo === 'artigos' && !pode(u, 'publicar')) return `(${a}publicado=1 OR ${a}autor_id=${Number(u.id)})`
    return '1=1'
  }
  const editavel = (tipo, x) => previa && pode(u, tipo) && (pode(u, 'publicar') || (!x.publicado && (tipo !== 'artigos' || x.autor_id === u.id)))

  // Coloca o item que está sendo editado no lugar do que está salvo.
  const mesclar = (tipo, lista, serve = () => true) => {
    if (sobrepor?.tipo !== tipo) return lista
    const x = sobrepor.linha, i = lista.findIndex((y) => y.id === x.id)
    if (i >= 0) return lista.map((y, j) => (j === i ? { ...y, ...x } : y))
    return serve(x) ? [x, ...lista] : lista
  }

  const lapis = (url, rotulo) => html`<a class="lapis" href='${url}' target="gaveta" title="${rotulo}" aria-label="${rotulo}">✎</a>`
  const marcar = (tipo, x, conteudo) => (previa
    ? html`<div class="editavel">${conteudo}${x.publicado ? '' : html`<span class="selo">rascunho</span>`}${editavel(tipo, x) && x.id ? lapis(`/${tipo}/${x.id}`, 'Editar') : ''}</div>`
    : conteudo)
  const lapisCfg = (ancora, rotulo) => (previa && pode(u, 'aparencia') ? lapis(`/aparencia#${ancora}`, rotulo) : '')

  const foto = (x) => (x.imagem ? html`<img class="foto" src="${x.imagem}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '')
  const cartaoArtigo = (a) => marcar('artigos', a, html`<a class="cartao ${a.estilo}" href="/artigo/${a.slug}">${foto(a)}<span class="serie">● ${a.serie}</span><h3>${a.titulo}</h3><p>${a.resumo}</p></a>`)
  const cartaoProduto = (p) => marcar('produtos', p, html`<a class="cartao" href="/produto/${p.slug}">${foto(p)}<span class="serie">● ${p.tipo}</span><h3>${p.nome}</h3><p>${p.para_quem}</p></a>`)
  const cartaoGrupo = (g) => marcar('grupos', g, html`<a class="colecao grupo-${g.id}" href="/curadoria/${g.slug}"><h3>${g.nome}</h3><p>${g.descricao}</p><span>Ver grupo →</span></a>`)
  const ferramenta = (f) => marcar('ferramentas', f, html`<a class="ferramenta" href="${f.url}" rel="noopener noreferrer" target="_blank"><h3>${f.nome}</h3><p>${f.descricao}</p></a>`)
  const filtros = (ativo) => html`<div class="filtros">${FILTROS.map(([v, n]) => html`<a class="${v === ativo ? 'ativo' : ''}" href="${v ? `/ferramentas?uso=${v}` : '/ferramentas'}">${n}</a>`)}</div>`
  const novo = (tipo, rotulo) => (previa && pode(u, tipo) ? html`<p><a class="novo" href='/${tipo}/novo' target="gaveta">+ ${rotulo}</a></p>` : '')

  const artigos = async (extra, ...p) => todos(`SELECT * FROM artigos WHERE ${visivel('artigos')} ${extra}`, ...p)
  const grupos = async () => mesclar('grupos', await todos(`SELECT * FROM grupos WHERE ${visivel('grupos')} ORDER BY ordem, nome`))
  const produtos = async (extra, ...p) => todos(`SELECT p.*, g.nome AS grupo, g.slug AS grupo_slug FROM produtos p JOIN grupos g ON g.id=p.grupo_id AND ${visivel('grupos', 'g.')} WHERE ${visivel('produtos', 'p.')} ${extra}`, ...p)

  async function ver(titulo, conteudo, cfg) {
    cfg ||= await config()
    let saida = String(await pagina(titulo, conteudo, { cfg, tema: ctx.tema, previa, lapisRodape: lapisCfg('rodape', 'Editar rodapé') }))
    if (previa) {
      // Os links continuam dentro da prévia; os de afiliado não contam clique.
      saida = saida.replace(/href="\/ir\/[^"]*"/g, 'href="#"')
        .replace(/href="\/(artigo\/|produto\/|curadoria|ferramentas|cultura|sobre|privacidade|transparencia|#|")/g, 'href="/previa/$1')
    }
    return c.html(raw(saida))
  }

  return {
    async inicio() {
      const cfg = await config()
      let lista = await artigos('ORDER BY destaque DESC, criado_em DESC, id DESC LIMIT ?', Number(cfg.quantidade) + 1)
      lista = mesclar('artigos', lista)
      const [destaque, ...resto] = lista
      const ferramentas = mesclar('ferramentas', await todos(`SELECT * FROM ferramentas WHERE ${visivel('ferramentas')} ORDER BY id LIMIT 4`))
      const gs = await grupos()
      const bloco = {
        destaque: () => (destaque ? marcar('artigos', destaque, html`<section class="destaque"><div>
            <span class="serie">● ${destaque.serie}</span><h1>${destaque.titulo}</h1><p>${destaque.resumo}</p>
            <a class="botao" href="/artigo/${destaque.slug}">Ler o artigo →</a></div>
          <span class="simbolo">${logo(360)}</span></section>`) : html`<section>${novo('artigos', 'Primeiro artigo')}</section>`),
        publicacoes: (t) => (resto.length || previa ? html`<section id="aprender"><h2>${t}</h2>${novo('artigos', 'Novo artigo')}<div class="grade colunas inicio">${resto.slice(0, Number(cfg.quantidade)).map(cartaoArtigo)}</div></section>` : ''),
        ferramentas: (t) => html`<section class="caixa"><div class="cabecalho"><h2>${t}</h2>${filtros('')}</div>${novo('ferramentas', 'Nova ferramenta')}<div class="grade quatro">${ferramentas.map(ferramenta)}</div></section>`,
        curadoria: (t) => html`<section class="curadoria"><h2>${t}</h2><p>${cfg.textos.aviso}</p>${novo('grupos', 'Novo grupo')}<div class="grade colunas">${gs.map(cartaoGrupo)}</div></section>`,
      }
      const ordem = [...cfg.blocos].filter((b) => bloco[b.id]).sort((a, b) => a.ordem - b.ordem)
      const mover = (b, d, seta, rotulo) => html`<button name="mover" value="${b.id}:${d}" title="${rotulo}" aria-label="${rotulo}">${seta}</button>`
      return ver('Tecnologia por outro ângulo', html`${ordem.map((b) => {
        if (!previa || !pode(u, 'aparencia')) return b.visivel ? bloco[b.id](b.titulo) : ''
        return html`<div class="bloco ${b.visivel ? '' : 'oculto'}"><form class="barra" method="post" action="/previa/mover">
          <span>${b.titulo}${b.visivel ? '' : ' (escondido)'}</span>${mover(b, -1, '↑', 'Subir')}${mover(b, 1, '↓', 'Descer')}${mover(b, 0, b.visivel ? 'Esconder' : 'Mostrar', 'Mostrar ou esconder')}
          <a href='/aparencia#blocos' target="gaveta">✎ Editar</a></form>${bloco[b.id](b.titulo)}</div>`
      })}`, cfg)
    },
    async cultura() {
      const lista = mesclar('artigos', await artigos("AND serie='Cultura digital' ORDER BY criado_em DESC, id DESC"), (x) => x.serie === 'Cultura digital')
      return ver('Cultura digital', html`<h1>Cultura digital</h1>${novo('artigos', 'Novo artigo')}${lista.length ? html`<div class="grade colunas">${lista.map(cartaoArtigo)}</div>` : html`<p>Em breve.</p>`}`)
    },
    async artigo(slug) {
      const a = sobrepor?.tipo === 'artigos' ? sobrepor.linha : (await artigos('AND slug=?', slug))[0]
      if (!a) return c.notFound()
      return ver(a.titulo, marcar('artigos', a, html`<article><span class="serie">● ${a.serie}</span><h1>${a.titulo}</h1>${foto(a)}
        ${String(a.corpo).split(/\r?\n\s*\r?\n/).map((p) => html`<p>${p}</p>`)}</article>`))
    },
    async ferramentas(uso) {
      let lista = await todos(`SELECT * FROM ferramentas WHERE ${visivel('ferramentas')} ORDER BY nome`)
      lista = mesclar('ferramentas', lista).filter((f) => !uso || f.uso === uso)
      return ver('Caixa de Ferramentas', html`<div class="cabecalho"><h1>Caixa de Ferramentas</h1>${filtros(uso || '')}</div>${novo('ferramentas', 'Nova ferramenta')}
        <div class="grade quatro">${lista.map(ferramenta)}</div>`)
    },
    async curadoria() {
      const cfg = await config()
      return ver('Curadoria', html`<h1>Curadoria</h1><p class="aviso">${cfg.textos.aviso}</p>${novo('grupos', 'Novo grupo')}
        <div class="grade colunas">${(await grupos()).map(cartaoGrupo)}</div>`, cfg)
    },
    async grupo(slug, tipo) {
      const g = (await grupos()).find((x) => x.slug === slug)
      if (!g) return c.notFound()
      const lista = mesclar('produtos', await produtos('AND g.id=? ORDER BY p.tipo, p.nome', g.id), (x) => Number(x.grupo_id) === g.id)
      const tipos = [...new Set(lista.map((p) => p.tipo))], t = tipos.includes(tipo) ? tipo : '', cfg = await config()
      const chip = (v, n) => html`<a class="${v === t ? 'ativo' : ''}" href="/curadoria/${g.slug}${v ? `?tipo=${encodeURIComponent(v)}` : ''}">${n}</a>`
      return ver(g.nome, html`<div class="cabecalho"><h1>${g.nome}</h1><div class="filtros">${chip('', 'Todos')}${tipos.map((x) => chip(x, x))}</div></div>
        <p>${g.descricao}</p><p class="aviso">${cfg.textos.aviso}</p>${novo('produtos', 'Novo produto')}
        ${lista.length ? html`<div class="grade colunas">${lista.filter((p) => !t || p.tipo === t).map(cartaoProduto)}</div>` : html`<p>Em breve.</p>`}`, cfg)
    },
    async produto(slug) {
      const p = sobrepor?.tipo === 'produtos' ? sobrepor.linha : (await produtos('AND p.slug=?', slug))[0]
      if (!p) return c.notFound()
      const cfg = await config()
      return ver(p.nome, marcar('produtos', p, html`<article><a class="serie" href="/curadoria/${p.grupo_slug}">● ${p.grupo} · ${p.tipo}</a><h1>${p.nome}</h1>${foto(p)}
        <p><strong>${Number(p.testado) ? 'Testado pelo Angulus.' : 'Pesquisado, ainda não testado.'}</strong></p>
        <h2>Para quem é</h2><p>${p.para_quem}</p><h2>Para quem não é</h2><p>${p.nao_para_quem}</p>
        <h2>Pontos fortes</h2><p>${p.pontos_fortes}</p><h2>Pontos fracos</h2><p>${p.pontos_fracos}</p>
        <p class="aviso">${cfg.textos.aviso}</p>
        <a class="botao" href="/ir/${p.slug}" rel="sponsored nofollow noopener" target="_blank">Ver na ${p.loja} →</a></article>`), cfg)
    },
    async texto(chave) {
      const cfg = await config()
      const [titulo, corpo] = { sobre: ['Sobre', cfg.textos.sobre], privacidade: ['Privacidade', cfg.textos.privacidade], transparencia: ['Transparência', `${cfg.textos.aviso}\n\n${cfg.textos.transparencia}`] }[chave]
      return ver(titulo, html`${lapisCfg('textos', 'Editar texto')}<article><h1>${titulo}</h1>${corpo.split(/\r?\n\s*\r?\n/).map((p) => html`<p>${p}</p>`)}</article>`, cfg)
    },
  }
}

// As mesmas rotas servem o site (em /) e a prévia (em /previa).
export function rotasDePaginas(app, base, contexto) {
  const p = (c) => paginas(c, contexto(c))
  app.get(base || '/', (c) => p(c).inicio())
  if (base) app.get(base + '/', (c) => p(c).inicio())
  app.get(base + '/cultura', (c) => p(c).cultura())
  app.get(base + '/artigo/:slug', (c) => p(c).artigo(c.req.param('slug')))
  app.get(base + '/ferramentas', (c) => p(c).ferramentas(USOS.includes(c.req.query('uso')) ? c.req.query('uso') : ''))
  app.get(base + '/curadoria', (c) => p(c).curadoria())
  app.get(base + '/curadoria/:slug', (c) => p(c).grupo(c.req.param('slug'), c.req.query('tipo')))
  app.get(base + '/produto/:slug', (c) => p(c).produto(c.req.param('slug')))
  for (const k of ['sobre', 'privacidade', 'transparencia']) app.get(`${base}/${k}`, (c) => p(c).texto(k))
}

export const publico = new Hono()
publico.get('/tema.css', temaCss)
rotasDePaginas(publico, '', () => ({}))

// Só redireciona para links cadastrados no banco, nunca para um endereço vindo do visitante.
publico.get('/ir/:slug', async (c) => {
  const p = await c.env.DB.prepare('SELECT p.id, p.link_afiliado FROM produtos p JOIN grupos g ON g.id=p.grupo_id AND g.publicado=1 WHERE p.publicado=1 AND p.slug=?').bind(c.req.param('slug')).first()
  if (!p || !p.link_afiliado.startsWith('https://')) return c.notFound()
  await c.env.DB.prepare('UPDATE produtos SET cliques=cliques+1 WHERE id=?').bind(p.id).run()
  return c.redirect(p.link_afiliado, 302)
})

// Editor visual: o site na tela, o formulário ao lado e a prévia antes de salvar.
import { Hono } from 'hono'
import { html } from 'hono/html'
import { paginas, rotasDePaginas } from './publico.js'
import { TIPOS, valido, tipoDe, podeMexer, buscar } from './admin.js'
import { lerAparencia } from './aparencia.js'
import { lerConfig, gravarConfig, temaCss } from './config.js'
import { registrar } from './auth.js'
import { lerImagem } from './midia.js'
import { tela, pode } from './tela.js'

export const editor = new Hono()

editor.get('/editor', (c) => {
  const u = c.get('usuario')
  const ir = [['Início', ''], ['Curadoria', 'curadoria'], ['Ferramentas', 'ferramentas'], ['Cultura digital', 'cultura'], ['Sobre', 'sobre'], ['Privacidade', 'privacidade']]
  const abrir = [['artigos', 'Artigos'], ['produtos', 'Produtos'], ['grupos', 'Grupos'], ['ferramentas', 'Ferramentas']].filter(([t]) => pode(u, t))
  return tela(c, 'Editor visual', html`<div class="editor">
    <div class="barra-editor">
      <nav>${ir.map(([n, p]) => html`<a href="/previa/${p}" target="previa">${n}</a>`)}</nav>
      <nav class="abrir">${abrir.map(([t, n]) => html`<a href="/${t}" target="gaveta">${n}</a>`)}${pode(u, 'aparencia') ? html`<a href="/aparencia" target="gaveta">Cores e textos</a>` : ''}</nav>
      <div class="telas" role="group" aria-label="Tamanho da tela"><button type="button" data-largura="computador" class="ativo">Computador</button><button type="button" data-largura="tablet">Tablet</button><button type="button" data-largura="celular">Celular</button></div>
    </div>
    <div class="area">
      <div class="palco"><iframe name="previa" title="Prévia do site" src="/previa/"></iframe></div>
      <iframe name="gaveta" title="Edição" src="/editor/ajuda"></iframe>
    </div>
  </div>`)
})
editor.get('/editor/ajuda', (c) => tela(c, 'Ajuda', html`<h2>Como editar</h2><p>Clique no <strong>✎</strong> de qualquer parte do site.</p><p>A prévia muda enquanto você digita. Nada vai ao ar até você clicar em <strong>Salvar</strong>.</p><p>Itens com o selo "rascunho" só aparecem para a equipe.</p>`))

// ---------- Prévia: o site com lápis, incluindo rascunhos permitidos ----------
const contexto = (c) => ({ previa: true, usuario: c.get('usuario') })
editor.get('/previa/tema.css', (c) => {
  let visual
  try { visual = JSON.parse(Buffer.from(c.req.query('d') || '', 'base64url').toString()) } catch { visual = undefined }
  return temaCss(c, visual)
})
rotasDePaginas(editor, '/previa', contexto)

// Prévia do que está no formulário, sem gravar nada.
editor.post('/previa/rascunho/:tipo/:id', async (c) => {
  const tipo = tipoDe(c); if (!tipo) return c.notFound()
  const u = c.get('usuario'), id = c.req.param('id')
  let atual = { id: 0, publicado: 0, estilo: 'normal', imagem: '', cor: '', autor_id: u.id }
  if (id !== 'novo') {
    atual = await buscar(c, tipo, id)
    if (!atual || !podeMexer(u, tipo, atual)) return c.notFound()
  }
  const f = await c.req.parseBody(), linha = { ...atual }
  for (const [n, t] of Object.entries(TIPOS[tipo].campos)) {
    if (f[n] === undefined) continue
    const v = String(f[n]).trim().slice(0, 20000)
    const restrito = Array.isArray(t) || /^(url|imagem|slug|cor|numero|grupo)/.test(t)
    linha[n] = !restrito || valido(t, v) ? v : atual[n] ?? ''
  }
  // Imagem escolhida e ainda não salva: aparece só nesta prévia.
  if (f.arquivo?.size) {
    const img = await lerImagem(f.arquivo)
    if (img.dados) linha.imagem = `data:image/${img.tipo === 'jpg' ? 'jpeg' : img.tipo};base64,${img.dados.toString('base64')}`
  }
  const p = paginas(c, { ...contexto(c), sobrepor: { tipo, linha } })
  if (tipo === 'artigos') return p.artigo(linha.slug)
  if (tipo === 'ferramentas') return p.ferramentas('')
  if (tipo === 'grupos') return p.curadoria()
  const g = await c.env.DB.prepare('SELECT nome, slug FROM grupos WHERE id=?').bind(linha.grupo_id ?? 0).first()
  Object.assign(linha, { grupo: g?.nome ?? '', grupo_slug: g?.slug ?? '' })
  return p.produto(linha.slug)
})

editor.post('/previa/aparencia', async (c) => {
  if (!pode(c.get('usuario'), 'aparencia')) return c.notFound()
  const f = await c.req.parseBody(), cfg = lerAparencia(f, await lerConfig(c.env))
  const tema = Buffer.from(JSON.stringify({ cores: cfg.cores, raio: cfg.raio, colunas: cfg.colunas })).toString('base64url')
  const p = paginas(c, { ...contexto(c), cfg, tema: `/previa/tema.css?d=${tema}` })
  const onde = String(f.onde || '')
  return ['sobre', 'privacidade', 'transparencia'].includes(onde) ? p.texto(onde) : p.inicio()
})

// Setas e "esconder" nos blocos da página inicial.
editor.post('/previa/mover', async (c) => {
  const u = c.get('usuario')
  if (!pode(u, 'aparencia')) return c.notFound()
  const [id, d] = String((await c.req.parseBody()).mover || '').split(':')
  const cfg = await lerConfig(c.env)
  const lista = [...cfg.blocos].sort((a, b) => a.ordem - b.ordem).map((b) => ({ ...b }))
  const i = lista.findIndex((b) => b.id === id)
  if (i < 0) return c.redirect('/previa/', 303)
  if (d === '0') lista[i].visivel = !lista[i].visivel
  else {
    const j = i + (d === '-1' ? -1 : 1)
    if (lista[j]) [lista[i], lista[j]] = [lista[j], lista[i]]
  }
  await gravarConfig(c.env, { ...cfg, blocos: lista.map((b, k) => ({ ...b, ordem: k + 1 })) })
  await registrar(c.env, u.email, 'mudou os blocos da página inicial')
  return c.redirect('/previa/', 303)
})

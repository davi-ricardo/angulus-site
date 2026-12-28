import { Hono } from 'hono'
import { html } from 'hono/html'
import { pagina } from './layout.js'

export const admin = new Hono()
const p = (c, t, corpo, status = 200) => c.html(pagina(t, corpo, { admin: true }), status)
const SIMNAO = ['0', '1']

// Só estas tabelas e colunas podem ser alteradas. Nada disso vem do visitante.
const TIPOS = {
  artigos: { titulo: 'titulo', campos: { titulo: 'texto', slug: 'slug', serie: ['Outro Ângulo', 'Caixa de Ferramentas', 'Modo Estudo', 'No Lab', 'Cultura digital'], resumo: 'texto', corpo: 'longo', destaque: SIMNAO, publicado: SIMNAO } },
  ferramentas: { titulo: 'nome', campos: { nome: 'texto', descricao: 'texto', uso: ['estudar', 'trabalhar', 'criar'], url: 'url', publicado: SIMNAO } },
  produtos: { titulo: 'nome', campos: { nome: 'texto', slug: 'slug', colecao: 'texto', para_quem: 'longo', nao_para_quem: 'longo', pontos_fortes: 'longo', pontos_fracos: 'longo', testado: SIMNAO, loja: 'texto', link_afiliado: 'url', publicado: SIMNAO } },
}

const valido = (tipo, v) => {
  if (Array.isArray(tipo)) return tipo.includes(v)
  if (!v || v.length > (tipo === 'longo' ? 20000 : 300)) return false
  if (tipo === 'slug') return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)
  if (tipo === 'url') return /^https:\/\/[^\s]+$/.test(v)
  return true
}

const ROTULOS = { titulo: 'Título', serie: 'Série', descricao: 'Descrição', colecao: 'Coleção', para_quem: 'Para quem é', nao_para_quem: 'Para quem não é', url: 'Endereço (https)', link_afiliado: 'Link de afiliado (https)', slug: 'Endereço curto (ex.: meu-artigo)' }
const campo = (nome, tipo, v = '') => html`<label>${ROTULOS[nome] || nome.replaceAll('_', ' ')}
  ${Array.isArray(tipo)
    ? html`<select name="${nome}">${tipo.map((o) => html`<option value="${o}" ${String(v) === o ? 'selected' : ''}>${tipo === SIMNAO ? (o === '1' ? 'Sim' : 'Não') : o}</option>`)}</select>`
    : tipo === 'longo'
      ? html`<textarea name="${nome}" rows="8" required>${v}</textarea>`
      : html`<input name="${nome}" value="${v}" required>`}</label>`

const formulario = (tipo, id, dados = {}, erro = '') => html`
  <h1>${id ? 'Editar' : 'Novo'}: ${tipo}</h1>
  ${erro ? html`<p class="aviso">${erro}</p>` : ''}
  <form method="post" action="/${tipo}/${id || 'novo'}" class="form">
    ${Object.entries(TIPOS[tipo].campos).map(([n, t]) => campo(n, t, dados[n]))}
    <button class="botao">Salvar</button>
  </form>
  ${id ? html`<form method="post" action="/${tipo}/${id}/apagar" class="form"><label class="linha"><input type="checkbox" required> Confirmo que quero apagar</label><button>Apagar</button></form>` : ''}`

const tipoDe = (c) => (Object.hasOwn(TIPOS, c.req.param('tipo')) ? c.req.param('tipo') : null)

admin.get('/', (c) => p(c, 'Painel', html`<h1>Painel</h1><p>Conectado como ${c.get('email')}.</p>`))

admin.get('/:tipo', async (c) => {
  const tipo = tipoDe(c); if (!tipo) return c.notFound()
  const { results } = await c.env.DB.prepare(`SELECT id, ${TIPOS[tipo].titulo} AS t, publicado FROM ${tipo} ORDER BY id DESC`).all()
  return p(c, tipo, html`<h1>${tipo}</h1><p><a class="botao" href="/${tipo}/novo">Novo</a></p>
    <ul class="lista">${results.map((r) => html`<li><a href="/${tipo}/${r.id}">${r.t}</a> ${r.publicado ? '(publicado)' : '(rascunho)'}</li>`)}</ul>`)
})

admin.get('/:tipo/:id', async (c) => {
  const tipo = tipoDe(c); if (!tipo) return c.notFound()
  const id = c.req.param('id')
  if (id === 'novo') return p(c, 'Novo', formulario(tipo))
  const dados = await c.env.DB.prepare(`SELECT * FROM ${tipo} WHERE id=?`).bind(id).first()
  return dados ? p(c, 'Editar', formulario(tipo, dados.id, dados)) : c.notFound()
})

admin.post('/:tipo/:id', async (c) => {
  const tipo = tipoDe(c); if (!tipo) return c.notFound()
  const id = c.req.param('id')
  if (id !== 'novo' && !/^\d+$/.test(id)) return c.notFound()
  const corpo = await c.req.parseBody()
  const cols = Object.keys(TIPOS[tipo].campos)
  const dados = Object.fromEntries(cols.map((n) => [n, String(corpo[n] ?? '').trim()]))
  const ruim = cols.find((n) => !valido(TIPOS[tipo].campos[n], dados[n]))
  const idForm = id === 'novo' ? null : id
  if (ruim) return p(c, 'Erro', formulario(tipo, idForm, dados, `Confira o campo "${ruim}".`), 400)
  const sql = idForm
    ? `UPDATE ${tipo} SET ${cols.map((n) => `${n}=?`).join(',')} WHERE id=?`
    : `INSERT INTO ${tipo} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`
  const valores = cols.map((n) => (TIPOS[tipo].campos[n] === SIMNAO ? Number(dados[n]) : dados[n]))
  try {
    await c.env.DB.prepare(sql).bind(...valores, ...(idForm ? [idForm] : [])).run()
  } catch (e) {
    if (!String(e).includes('UNIQUE')) throw e
    return p(c, 'Erro', formulario(tipo, idForm, dados, 'Esse slug já existe.'), 400)
  }
  return c.redirect(`/${tipo}`, 303)
})

admin.post('/:tipo/:id/apagar', async (c) => {
  const tipo = tipoDe(c); if (!tipo) return c.notFound()
  await c.env.DB.prepare(`DELETE FROM ${tipo} WHERE id=?`).bind(c.req.param('id')).run()
  return c.redirect(`/${tipo}`, 303)
})

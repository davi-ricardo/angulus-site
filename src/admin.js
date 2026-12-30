import { Hono } from 'hono'
import { html } from 'hono/html'
import { registrar } from './auth.js'
import { tela, aviso, pode } from './tela.js'
import { hex } from './config.js'
import { CAMINHO, lerImagem, guardarImagem } from './midia.js'

export const admin = new Hono()
const SIMNAO = ['0', '1']

// Só estas tabelas e colunas podem ser alteradas. Nada disso vem do visitante.
// "?" no fim do tipo = campo opcional.
export const TIPOS = {
  artigos: { titulo: 'titulo', campos: { titulo: 'texto', slug: 'slug', serie: ['Outro Ângulo', 'Caixa de Ferramentas', 'Modo Estudo', 'No Lab', 'Cultura digital'], resumo: 'texto', corpo: 'longo', imagem: 'imagem?', estilo: ['normal', 'azul', 'escuro'], destaque: SIMNAO, publicado: SIMNAO } },
  ferramentas: { titulo: 'nome', campos: { nome: 'texto', descricao: 'texto', uso: ['estudar', 'trabalhar', 'criar'], url: 'url', publicado: SIMNAO } },
  produtos: { titulo: 'nome', campos: { nome: 'texto', slug: 'slug', grupo_id: 'grupo', tipo: 'texto', imagem: 'imagem?', para_quem: 'longo', nao_para_quem: 'longo', pontos_fortes: 'longo', pontos_fracos: 'longo', testado: SIMNAO, loja: 'texto', link_afiliado: 'url', publicado: SIMNAO } },
  grupos: { titulo: 'nome', campos: { nome: 'texto', slug: 'slug', descricao: 'texto', cor: 'cor?', ordem: 'numero', publicado: SIMNAO } },
}
const ROTULOS = { pontos_fortes: 'Pontos fortes', pontos_fracos: 'Pontos fracos', titulo: 'Título', serie: 'Série', descricao: 'Descrição', grupo_id: 'Grupo', tipo: 'Tipo (ex.: Mousepad, Light bar, Memória RAM)', imagem: 'Endereço da imagem (preenchido ao enviar)', estilo: 'Estilo do cartão', cor: 'Cor do grupo (ex.: #2563D9, opcional)', ordem: 'Posição (1 aparece primeiro)', para_quem: 'Para quem é', nao_para_quem: 'Para quem não é', url: 'Endereço (https)', link_afiliado: 'Link de afiliado (https)', slug: 'Endereço curto (ex.: meu-artigo)' }

export const valido = (tipo, v) => {
  if (Array.isArray(tipo)) return tipo.includes(v)
  if (tipo.endsWith('?')) { if (!v) return true; tipo = tipo.slice(0, -1) }
  if (!v || v.length > (tipo === 'longo' ? 20000 : 300)) return false
  if (tipo === 'imagem') return CAMINHO.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v)
  if (tipo === 'slug') return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)
  if (tipo === 'url') return /^https:\/\/[^\s"'<>]+$/.test(v)
  if (tipo === 'cor') return hex(v)
  if (tipo === 'numero' || tipo === 'grupo') return /^\d{1,6}$/.test(v)
  return true
}

const campo = (nome, tipo, v, grupos, travado) => {
  const opcoes = Array.isArray(tipo) ? tipo.map((o) => [o, tipo === SIMNAO ? (o === '1' ? 'Sim' : 'Não') : o]) : tipo === 'grupo' ? grupos.map((g) => [String(g.id), g.nome]) : null
  if (travado) return ''
  return html`<label>${ROTULOS[nome] || nome[0].toUpperCase() + nome.slice(1)}
  ${opcoes
    ? html`<select name="${nome}">${opcoes.map(([o, n]) => html`<option value="${o}" ${String(v) === o ? 'selected' : ''}>${n}</option>`)}</select>`
    : tipo === 'longo'
      ? html`<textarea name="${nome}" rows="8" required>${v}</textarea>`
      : html`<input name="${nome}" value="${v ?? ''}" ${tipo.endsWith('?') ? '' : 'required'}>`}</label>`
}

// Quem não publica não vê os campos que colocam algo no ar.
const travados = (u) => (pode(u, 'publicar') ? [] : ['publicado', 'destaque'])

async function formulario(c, tipo, id, dados = {}, erro = '', status = 200) {
  const u = c.get('usuario'), fora = travados(u)
  const grupos = tipo === 'produtos' ? (await c.env.DB.prepare('SELECT id,nome FROM grupos ORDER BY ordem,nome').all()).results : []
  return tela(c, id ? 'Editar' : 'Novo', html`
  <h1>${id ? 'Editar' : 'Novo'}: ${tipo}</h1>${c.req.query('salvo') ? aviso('Salvo.') : ''}${aviso(erro)}
  ${fora.length ? aviso('Você salva como rascunho. Quem tem permissão de publicar coloca no ar.') : ''}
  <form method="post" action="/${tipo}/${id || 'novo'}" class="form" enctype="multipart/form-data">
    ${Object.entries(TIPOS[tipo].campos).map(([n, t]) => campo(n, t, dados[n], grupos, fora.includes(n)))}
    ${TIPOS[tipo].campos.imagem ? html`<label>Enviar imagem (JPG, PNG ou WEBP, até 3 MB)<input type="file" name="arquivo" accept="image/jpeg,image/png,image/webp"></label>` : ''}
    <div class="acoes"><button class="botao">Salvar</button><button class="ver" formaction="/previa/rascunho/${tipo}/${id || 'novo'}" formtarget="previa" formnovalidate>Pré-visualizar</button></div>
  </form>
  ${id ? html`<form method="post" action="/${tipo}/${id}/apagar" class="form"><label class="linha"><input type="checkbox" required> Confirmo que quero apagar</label><button>Apagar</button></form>` : ''}`, status)
}

// Confere a permissão em TODA rota, não só no menu.
export const tipoDe = (c) => {
  const t = c.req.param('tipo')
  return Object.hasOwn(TIPOS, t) && pode(c.get('usuario'), t) ? t : null
}
// Sem permissão de publicar: só rascunhos, e artigos só os próprios.
export const podeMexer = (u, tipo, linha) => pode(u, 'publicar') || (!linha.publicado && (tipo !== 'artigos' || linha.autor_id === u.id))
export const buscar = (c, tipo, id) => (/^\d+$/.test(id) ? c.env.DB.prepare(`SELECT * FROM ${tipo} WHERE id=?`).bind(id).first() : null)

admin.get('/', async (c) => {
  const u = c.get('usuario')
  const top = pode(u, 'produtos') ? (await c.env.DB.prepare('SELECT nome,cliques FROM produtos ORDER BY cliques DESC LIMIT 5').all()).results : []
  return tela(c, 'Painel', html`<h1>Olá, ${u.nome}</h1><p><a class="botao" href="/editor">Abrir o editor visual</a></p>${top.length ? html`<h2>Links mais clicados</h2><ul class="lista">${top.map((p) => html`<li><span>${p.nome}</span><span>${p.cliques} cliques</span></li>`)}</ul>` : ''}`)
})

admin.get('/:tipo', async (c) => {
  const tipo = tipoDe(c); if (!tipo) return c.notFound()
  const { results } = await c.env.DB.prepare(`SELECT * FROM ${tipo} ORDER BY id DESC`).all()
  return tela(c, tipo, html`<h1>${tipo[0].toUpperCase() + tipo.slice(1)}</h1><p><a class="botao" href="/${tipo}/novo">Novo</a></p>
    <ul class="lista">${results.map((r) => html`<li>${podeMexer(c.get('usuario'), tipo, r) ? html`<a href="/${tipo}/${r.id}">${r[TIPOS[tipo].titulo]}</a>` : html`<span>${r[TIPOS[tipo].titulo]}</span>`}<span>${r.publicado ? 'publicado' : 'rascunho'}</span></li>`)}</ul>`)
})

admin.get('/:tipo/:id', async (c) => {
  const tipo = tipoDe(c); if (!tipo) return c.notFound()
  if (c.req.param('id') === 'novo') return formulario(c, tipo)
  const dados = await buscar(c, tipo, c.req.param('id'))
  return dados && podeMexer(c.get('usuario'), tipo, dados) ? formulario(c, tipo, dados.id, dados) : c.notFound()
})

admin.post('/:tipo/:id', async (c) => {
  const tipo = tipoDe(c); if (!tipo) return c.notFound()
  const u = c.get('usuario'), id = c.req.param('id'), novo = id === 'novo'
  if (!novo) {
    const atual = await buscar(c, tipo, id)
    if (!atual || !podeMexer(u, tipo, atual)) return c.notFound()
  }
  const corpo = await c.req.parseBody()
  const cols = Object.keys(TIPOS[tipo].campos).filter((n) => !travados(u).includes(n))
  const dados = Object.fromEntries(cols.map((n) => [n, String(corpo[n] ?? '').trim()]))
  const idForm = novo ? null : id
  let imagem
  if (TIPOS[tipo].campos.imagem && corpo.arquivo?.size) {
    imagem = await lerImagem(corpo.arquivo)
    if (imagem.erro) return formulario(c, tipo, idForm, dados, imagem.erro, 400)
  }
  const ruim = cols.find((n) => !valido(TIPOS[tipo].campos[n], dados[n]))
  if (ruim) return formulario(c, tipo, idForm, dados, `Confira o campo "${ROTULOS[ruim] || ruim}".`, 400)
  if (tipo === 'produtos' && !(await c.env.DB.prepare('SELECT 1 FROM grupos WHERE id=?').bind(dados.grupo_id).first())) return formulario(c, tipo, idForm, dados, 'Escolha um grupo.', 400)

  if (imagem) dados.imagem = guardarImagem(c.env, imagem)

  const valores = cols.map((n) => (TIPOS[tipo].campos[n] === SIMNAO ? Number(dados[n]) : dados[n]))
  const extra = novo && tipo === 'artigos' ? ['autor_id'] : []
  const sql = novo
    ? `INSERT INTO ${tipo} (${[...cols, ...extra].join(',')}) VALUES (${[...cols, ...extra].map(() => '?').join(',')})`
    : `UPDATE ${tipo} SET ${cols.map((n) => `${n}=?`).join(',')} WHERE id=?`
  try {
    var r = await c.env.DB.prepare(sql).bind(...valores, ...(novo ? extra.map(() => u.id) : [id])).run()
  } catch (e) {
    if (!String(e).includes('UNIQUE')) throw e
    return formulario(c, tipo, idForm, dados, 'Esse endereço curto já existe.', 400)
  }
  await registrar(c.env, u.email, `${novo ? 'criou' : 'editou'} em ${tipo}`, dados[TIPOS[tipo].titulo])
  return c.redirect(`/${tipo}/${novo ? r.meta.last_row_id : id}?salvo=1`, 303)
})

admin.post('/:tipo/:id/apagar', async (c) => {
  const tipo = tipoDe(c); if (!tipo) return c.notFound()
  const linha = await buscar(c, tipo, c.req.param('id'))
  if (!linha || !podeMexer(c.get('usuario'), tipo, linha)) return c.notFound()
  if (tipo === 'grupos' && (await c.env.DB.prepare('SELECT 1 FROM produtos WHERE grupo_id=?').bind(linha.id).first()))
    return formulario(c, tipo, linha.id, linha, 'Esse grupo ainda tem produtos. Mova ou apague os produtos antes.', 400)
  await c.env.DB.prepare(`DELETE FROM ${tipo} WHERE id=?`).bind(linha.id).run()
  await registrar(c.env, c.get('usuario').email, `apagou em ${tipo}`, linha[TIPOS[tipo].titulo])
  return c.redirect(`/${tipo}?salvo=1`, 303)
})

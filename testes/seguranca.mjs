// Testes de segurança. Usam um banco temporário e não tocam no seu.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import http from 'node:http'
import { totp } from '../src/auth.js'

const dir = mkdtempSync(join(tmpdir(), 'angulus-')), PORTA = 8799
const srv = spawn(process.execPath, ['src/servidor.js'], { stdio: 'ignore', env: { ...process.env, DADOS: dir, PORT: String(PORTA), EXEMPLOS: 'sim', ADMIN_HOST: 'admin.localhost', SEGREDO: 't'.repeat(40), SETUP_TOKEN: 'abc123', ACCESS_AUD: '' } })

function pedir(host, caminho, { corpo, cookie, origem = `http://${host}:${PORTA}` } = {}) {
  return new Promise((ok, ruim) => {
    const dados = corpo ? new URLSearchParams(corpo).toString() : null
    const r = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: dados !== null ? 'POST' : 'GET',
      headers: { host: `${host}:${PORTA}`, ...(cookie && { cookie }), ...(dados !== null && { 'content-type': 'application/x-www-form-urlencoded', 'content-length': Buffer.byteLength(dados), ...(origem && { origin: origem }) }) } }, (res) => {
      let t = ''; res.on('data', (d) => (t += d)); res.on('end', () => ok({ s: res.statusCode, t, h: res.headers, cookie: res.headers['set-cookie']?.[0]?.split(';')[0] }))
    })
    r.on('error', ruim); r.end(dados ?? undefined)
  })
}
const site = (p, o) => pedir('localhost', p, o), painel = (p, o) => pedir('admin.localhost', p, o)
const passo = () => Math.floor(Date.now() / 30000)
let n = 0
const ok = (cond, nome) => { assert.ok(cond, nome); n++; console.log('OK   ', nome) }

try {
  for (let i = 0; ; i++) { try { await site('/'); break } catch { if (i > 60) throw new Error('servidor não subiu'); await new Promise((r) => setTimeout(r, 500)) } }
  for (const p of ['/', '/curadoria', '/curadoria/setup', '/produto/exemplo-teclado', '/ferramentas', '/tema.css']) ok((await site(p)).s === 200, `site abre ${p}`)
  for (const p of ['/admin', '/wp-admin', '/entrar', '/configurar', '/usuarios', '/aparencia', '/.env', '/.dev.vars']) ok((await site(p)).s === 404, `site público não mostra ${p}`)
  ok((await painel('/usuarios')).s === 303, 'painel sem login manda para a entrada')
  ok((await painel('/configurar', { corpo: { codigo: 'errado', nome: 'x', email: 'x@x.com', senha: 'uma-senha-bem-longa-1' } })).s === 400, 'código de configuração errado é recusado')

  // Dono
  const dono = { email: 'davi@exemplo.com', senha: 'senha-do-dono-123' }
  const criado = await painel('/configurar', { corpo: { codigo: 'abc123', nome: 'Davi', ...dono } })
  const cd = criado.cookie
  ok(criado.s === 303 && /HttpOnly/i.test(criado.h['set-cookie'][0]) && /SameSite=Strict/i.test(criado.h['set-cookie'][0]), 'dono criado, cookie protegido')
  ok((await painel('/configurar')).s === 404, 'configuração fecha depois do primeiro dono')
  ok((await painel('/usuarios', { cookie: cd })).h.location === '/ativar-2fa', 'sem duas etapas não usa o painel')
  const chave = (await painel('/ativar-2fa', { cookie: cd })).t.match(/<code>([A-Z2-7]{32})<\/code>/)[1]
  const ativou = await painel('/ativar-2fa', { cookie: cd, corpo: { codigo: await totp(chave, passo()) } })
  const reserva = [...ativou.t.matchAll(/<code>([A-Z0-9]{10})<\/code>/g)].map((m) => m[1])
  ok(reserva.length === 8, 'duas etapas ativadas com 8 códigos de reserva')
  ok((await painel('/entrar', { corpo: dono })).s === 401, 'senha sem o segundo código é recusada')
  ok((await painel('/entrar', { corpo: { ...dono, codigo: reserva[0] } })).s === 303, 'código de reserva funciona')
  ok((await painel('/entrar', { corpo: { ...dono, codigo: reserva[0] } })).s === 401, 'código de reserva não vale duas vezes')
  ok((await painel('/artigos/1/apagar', { cookie: cd, origem: 'https://atacante.example', corpo: {} })).s === 403, 'formulário de outro site é recusado')
  ok((await painel('/artigos/1/apagar', { cookie: cd, origem: '', corpo: {} })).s === 403, 'formulário sem origem é recusado')

  // Redator
  const convite = await painel('/usuarios', { cookie: cd, corpo: { nome: 'Ana', email: 'ana@exemplo.com', p_artigos: '1', minha: dono.senha } })
  const prov = convite.t.match(/<code>([A-Z0-9]{16})<\/code>/)[1]
  ok(true, 'dono cria redator')
  let ca = (await painel('/entrar', { corpo: { email: 'ana@exemplo.com', senha: prov } })).cookie
  ok((await painel('/artigos', { cookie: ca })).h.location === '/senha', 'senha provisória precisa ser trocada')
  ca = (await painel('/senha', { cookie: ca, corpo: { atual: prov, nova: 'senha-da-redatora-9' } })).cookie
  const chaveAna = (await painel('/ativar-2fa', { cookie: ca })).t.match(/<code>([A-Z2-7]{32})<\/code>/)[1]
  await painel('/ativar-2fa', { cookie: ca, corpo: { codigo: await totp(chaveAna, passo()) } })
  ok((await painel('/artigos', { cookie: ca })).s === 200, 'redator abre artigos')
  for (const p of ['/usuarios', '/usuarios/1', '/historico', '/produtos', '/grupos', '/aparencia', '/ferramentas/novo'])
    ok((await painel(p, { cookie: ca })).s === 404, `redator não abre ${p}`)
  ok((await painel('/produtos/1', { cookie: ca, corpo: { link_afiliado: 'https://golpe.example' } })).s === 404, 'redator não troca link de afiliado')
  ok((await painel('/aparencia', { cookie: ca, corpo: { restaurar: '1' } })).s === 404, 'redator não muda cores')
  ok((await painel('/artigos/1', { cookie: ca, corpo: { titulo: 'x' } })).s === 404, 'redator não edita artigo publicado')
  const artigo = { titulo: 'Rascunho da Ana <script>', slug: 'rascunho-ana', serie: 'No Lab', resumo: 'r', corpo: 'c', estilo: 'normal', publicado: '1', destaque: '1' }
  ok((await painel('/artigos/novo', { cookie: ca, corpo: artigo })).s === 303, 'redator cria rascunho')
  ok((await site('/artigo/rascunho-ana')).s === 404, 'rascunho não aparece mesmo forçando "publicado"')

  // Dono publica, muda cores e bloqueia
  const lista = (await painel('/artigos', { cookie: cd })).t
  const id = lista.match(/href="\/artigos\/(\d+)">Rascunho/)[1]
  await painel(`/artigos/${id}`, { cookie: cd, corpo: { ...artigo, destaque: '0' } })
  const pub = await site('/artigo/rascunho-ana')
  ok(pub.s === 200 && !pub.t.includes('<script>x') && pub.t.includes('&lt;script&gt;'), 'dono publica e o texto sai escapado')
  await painel('/aparencia', { cookie: cd, corpo: { cor_azul_0: '#AA0000', cor_fundo_0: 'red;}body{display:none', colunas: '4', raio: '0', quantidade: '3', ver_curadoria: '1' } })
  const css = (await site('/tema.css')).t
  ok(css.includes('#AA0000') && css.includes('--colunas:4') && !css.includes('display:none'), 'cores mudam e valor malicioso é ignorado')
  await painel('/usuarios/2', { cookie: cd, corpo: { p_artigos: '1', minha: dono.senha } })
  ok((await painel('/artigos', { cookie: ca })).h.location === '/entrar', 'bloquear derruba a sessão na hora')
  ok((await site('/estilo.css')).s === 200 && (await site('/..%2f.env')).s === 404, 'arquivos públicos abrem, o resto não')
  const seguro = await pedir('painel.invalido', '/entrar')
  ok(seguro.s === 404, 'endereço de painel desconhecido não mostra o login')
  // Editor visual
  const previa = await painel('/previa/', { cookie: cd })
  ok(previa.s === 200 && previa.t.includes('class="lapis"') && previa.h['x-frame-options'] === 'SAMEORIGIN', 'dono vê a prévia com lápis')
  const inicio = await site('/')
  ok(!inicio.t.includes('lapis') && !inicio.t.includes('editor.js') && inicio.h['x-frame-options'] === 'DENY', 'site público sem lápis e sem quadro')
  ok((await site('/previa/')).s === 404 && (await site('/editor')).s === 404, 'site público não tem editor')
  ok((await painel('/previa/')).s === 303, 'prévia exige login')
  const ensaio = await painel('/previa/rascunho/artigos/1', { cookie: cd, corpo: { titulo: 'Título só na prévia', slug: 'quando-o-linux-vale-a-pena', corpo: 'x' } })
  ok(ensaio.t.includes('Título só na prévia') && !(await site('/artigo/quando-o-linux-vale-a-pena')).t.includes('só na prévia'), 'prévia não grava nada')
  await painel('/artigos/novo', { cookie: cd, corpo: { ...artigo, titulo: 'Segredo do dono', slug: 'segredo', publicado: '0', destaque: '0' } })
  const cn = (await painel('/usuarios/2', { cookie: cd, corpo: { p_artigos: '1', ativo: '1', minha: dono.senha } }), (await painel('/entrar', { corpo: { email: 'ana@exemplo.com', senha: 'senha-da-redatora-9', codigo: await totp(chaveAna, passo() + 1) } })).cookie)
  ok((await painel('/previa/artigo/segredo', { cookie: cn })).s === 404, 'redator não vê rascunho dos outros')
  ok((await painel('/previa/mover', { cookie: cn, corpo: { mover: 'curadoria:-1' } })).s === 404, 'redator não move blocos')

  const enviar = async (bytes) => {
    const f = new FormData()
    for (const [k, v] of Object.entries({ ...artigo, slug: 'com-imagem', imagem: '' })) f.set(k, v)
    f.set('arquivo', new Blob([bytes]), 'foto.png')
    const r = new Request('http://x/', { method: 'POST', body: f })
    return new Promise((res, rej) => r.arrayBuffer().then((b) => {
      const q = http.request({ host: '127.0.0.1', port: PORTA, path: '/artigos/novo', method: 'POST', headers: { host: `admin.localhost:${PORTA}`, origin: `http://admin.localhost:${PORTA}`, cookie: cd, 'content-type': r.headers.get('content-type'), 'content-length': b.byteLength } }, (x) => { x.resume(); res(x) })
      q.on('error', rej); q.end(Buffer.from(b))
    }))
  }
  ok((await enviar('<svg onload=alert(1)>')).statusCode === 400, 'arquivo que não é imagem é recusado')
  ok((await enviar(Buffer.from('89504e470d0a1a0a0000', 'hex'))).statusCode === 303, 'imagem PNG é aceita')
  const caminho = (await site('/artigo/com-imagem')).t.match(/\/imagens\/[a-f0-9]{32}\.png/)?.[0]
  ok(caminho && (await site(caminho)).s === 200, 'imagem enviada aparece no site')

  const clique = await site('/ir/exemplo-teclado')
  ok(clique.s === 302 && clique.h.location.startsWith('https://'), 'link de afiliado redireciona')

  for (let i = 0; i < 5; i++) await painel('/entrar', { corpo: { email: 'alvo@exemplo.com', senha: 'chute' } })
  ok((await painel('/entrar', { corpo: { email: 'alvo@exemplo.com', senha: 'chute' } })).s === 429, 'muitas tentativas bloqueiam')
  console.log(`\n${n} testes passaram.`)
} finally {
  srv.kill()
  await new Promise((r) => setTimeout(r, 500))
  try { rmSync(dir, { recursive: true, force: true }) } catch {}
}

import { Hono } from 'hono'
import { html, raw } from 'hono/html'
import qrcode from 'qrcode-generator'
import * as A from './auth.js'
import { tela, aviso, campoSenha, pode, PERMISSOES } from './tela.js'

export const contas = new Hono()
const limpo = (v) => String(v ?? '').trim()
const db = (c) => c.env.DB
const temDono = async (c) => Boolean(await db(c).prepare("SELECT 1 FROM usuarios WHERE papel='dono'").first())
const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200

// ---------- Primeiro acesso: cria o dono ----------
const formConfigurar = (erro) => html`<h1>Criar a conta do dono</h1>${aviso(erro)}
  <form method="post" class="form"><label>Código de configuração<input name="codigo" required autocomplete="off"></label>
  <label>Seu nome<input name="nome" required maxlength="100"></label><label>Seu e-mail<input type="email" name="email" required></label>
  ${campoSenha('senha', 'Senha (12 caracteres ou mais)', 'new-password')}<button class="botao">Criar conta</button></form>`

contas.get('/configurar', async (c) => ((await temDono(c)) || !c.env.SETUP_TOKEN ? c.notFound() : tela(c, 'Configurar', formConfigurar())))
contas.post('/configurar', async (c) => {
  if ((await temDono(c)) || !c.env.SETUP_TOKEN) return c.notFound()
  const ip = 'setup:' + (c.req.header('cf-connecting-ip') || 'local')
  if (await A.bloqueado(c.env, ip, 5)) return tela(c, 'Aguarde', aviso('Muitas tentativas. Espere 15 minutos.'), 429)
  const f = await c.req.parseBody()
  const nome = limpo(f.nome), email = limpo(f.email).toLowerCase(), senha = String(f.senha || '')
  if (limpo(f.codigo) !== c.env.SETUP_TOKEN) { await A.contarTentativa(c.env, ip); return tela(c, 'Configurar', formConfigurar('Código de configuração incorreto.'), 400) }
  const erro = !nome || !emailValido(email) ? 'Confira o nome e o e-mail.' : A.senhaFraca(senha)
  if (erro) return tela(c, 'Configurar', formConfigurar(erro), 400)
  const r = await db(c).prepare("INSERT INTO usuarios (nome,email,senha,papel) VALUES (?,?,?,'dono')").bind(nome, email, await A.criarHash(senha, c.env.SEGREDO)).run()
  await A.registrar(c.env, email, 'criou a conta do dono')
  await A.abrirSessao(c, r.meta.last_row_id)
  return c.redirect('/ativar-2fa', 303)
})

// ---------- Entrar e sair ----------
const formEntrar = (erro) => html`<h1>Entrar</h1>${aviso(erro)}<form method="post" class="form">
  <label>E-mail<input type="email" name="email" autocomplete="username" required></label>${campoSenha('senha', 'Senha')}
  <label>Código do autenticador (vazio no primeiro acesso)<input name="codigo" autocomplete="one-time-code" maxlength="20"></label>
  <button class="botao">Entrar</button></form>`

contas.get('/entrar', async (c) => ((await temDono(c)) ? tela(c, 'Entrar', formEntrar()) : c.redirect('/configurar')))
contas.post('/entrar', async (c) => {
  const f = await c.req.parseBody()
  const email = limpo(f.email).toLowerCase().slice(0, 200), codigo = limpo(f.codigo).replace(/[\s-]/g, '').toUpperCase()
  const ip = c.req.header('cf-connecting-ip') || 'local'
  const chave = `login:${email}:${ip}`
  if ((await A.bloqueado(c.env, chave, 5)) || (await A.bloqueado(c.env, `ip:${ip}`, 20))) return tela(c, 'Aguarde', aviso('Muitas tentativas. Espere 15 minutos.'), 429)

  const u = await db(c).prepare('SELECT * FROM usuarios WHERE email=?').bind(email).first()
  // A senha é calculada mesmo quando o e-mail não existe, para não revelar quem tem conta.
  let ok = (await A.conferirSenha(String(f.senha || '').slice(0, 200), u?.senha, c.env.SEGREDO)) && u?.ativo === 1
  if (ok && u.totp_ativo) {
    const passo = /^\d{6}$/.test(codigo) ? await A.conferirTotp(await A.decifrar(u.totp, c.env.SEGREDO), codigo, u.totp_passo) : 0
    if (passo) await db(c).prepare('UPDATE usuarios SET totp_passo=? WHERE id=?').bind(passo, u.id).run()
    else {
      const guardados = u.codigos.split(',').filter(Boolean), h = codigo && (await A.sha(codigo))
      ok = guardados.includes(h)
      if (ok) await db(c).prepare('UPDATE usuarios SET codigos=? WHERE id=?').bind(guardados.filter((x) => x !== h).join(','), u.id).run()
    }
  }
  if (!ok) {
    await A.contarTentativa(c.env, chave); await A.contarTentativa(c.env, `ip:${ip}`)
    await A.registrar(c.env, email, 'login recusado', ip)
    return tela(c, 'Entrar', formEntrar('E-mail, senha ou código incorretos.'), 401)
  }
  await A.abrirSessao(c, u.id)
  await A.registrar(c.env, email, 'entrou', ip)
  return c.redirect('/', 303)
})
contas.post('/sair', async (c) => { await A.fecharSessao(c); return c.redirect('/entrar', 303) })

// ---------- Minha conta, senha e duas etapas ----------
const formSenha = (erro, obrigatorio) => html`<h1>Trocar senha</h1>${obrigatorio ? aviso('Troque a senha provisória antes de continuar.') : ''}${aviso(erro)}
  <form method="post" action="/senha" class="form">${campoSenha('atual', 'Senha atual')}${campoSenha('nova', 'Senha nova (12 caracteres ou mais)', 'new-password')}<button class="botao">Salvar senha</button></form>`

contas.get('/conta', (c) => tela(c, 'Minha conta', html`${formSenha()}<form method="post" action="/sair" class="form"><button>Sair</button></form>`))
contas.get('/senha', (c) => tela(c, 'Senha', formSenha('', c.get('usuario').trocar_senha)))
contas.post('/senha', async (c) => {
  const u = c.get('usuario'), f = await c.req.parseBody(), nova = String(f.nova || '')
  const chave = `senha:${u.id}`
  if (await A.bloqueado(c.env, chave, 5)) return tela(c, 'Aguarde', aviso('Muitas tentativas. Espere 15 minutos.'), 429)
  const certa = await A.conferirSenha(String(f.atual || ''), u.senha, c.env.SEGREDO)
  if (!certa) await A.contarTentativa(c.env, chave)
  const erro = !certa ? 'Senha atual incorreta.' : A.senhaFraca(nova) || (nova === f.atual ? 'A senha nova precisa ser diferente.' : '')
  if (erro) return tela(c, 'Senha', formSenha(erro), 400)
  await db(c).batch([
    db(c).prepare('UPDATE usuarios SET senha=?, trocar_senha=0 WHERE id=?').bind(await A.criarHash(nova, c.env.SEGREDO), u.id),
    db(c).prepare('DELETE FROM sessoes WHERE usuario_id=?').bind(u.id),
  ])
  await A.abrirSessao(c, u.id)
  await A.registrar(c.env, u.email, 'trocou a senha')
  return c.redirect('/', 303)
})

async function telaTotp(c, segredo, erro, status) {
  const u = c.get('usuario')
  const qr = qrcode(0, 'M')
  qr.addData(`otpauth://totp/Angulus:${encodeURIComponent(u.email)}?secret=${segredo}&issuer=Angulus`); qr.make()
  return tela(c, 'Duas etapas', html`<h1>Ativar verificação em duas etapas</h1>${aviso(erro)}
    <p>Abra um aplicativo autenticador (Google Authenticator, Microsoft Authenticator ou similar), leia o QR code e digite o código de 6 números.</p>
    <div class="qr">${raw(qr.createSvgTag({ cellSize: 5, margin: 12, scalable: false }))}</div>
    <p>Sem câmera? Digite esta chave no aplicativo: <code>${segredo}</code></p>
    <form method="post" class="form"><label>Código de 6 números<input name="codigo" inputmode="numeric" required maxlength="6"></label><button class="botao">Ativar</button></form>`, status)
}
contas.get('/ativar-2fa', async (c) => {
  const u = c.get('usuario')
  if (u.totp_ativo) return c.redirect('/')
  let segredo
  if (u.totp) segredo = await A.decifrar(u.totp, c.env.SEGREDO)
  else {
    segredo = A.novoSegredoTotp()
    await db(c).prepare('UPDATE usuarios SET totp=? WHERE id=?').bind(await A.cifrar(segredo, c.env.SEGREDO), u.id).run()
  }
  return telaTotp(c, segredo)
})
contas.post('/ativar-2fa', async (c) => {
  const u = c.get('usuario')
  if (u.totp_ativo || !u.totp) return c.redirect('/')
  const segredo = await A.decifrar(u.totp, c.env.SEGREDO)
  const passo = await A.conferirTotp(segredo, limpo((await c.req.parseBody()).codigo), 0)
  if (!passo) return telaTotp(c, segredo, 'Código incorreto. Confira se o relógio do celular está certo.', 400)
  const codigos = Array.from({ length: 8 }, () => A.codigoAleatorio(10))
  await db(c).prepare('UPDATE usuarios SET totp_ativo=1, totp_passo=?, codigos=? WHERE id=?')
    .bind(passo, (await Promise.all(codigos.map(A.sha))).join(','), u.id).run()
  await A.registrar(c.env, u.email, 'ativou as duas etapas')
  return tela(c, 'Códigos de reserva', html`<h1>Guarde estes códigos</h1><p class="aviso">Cada um vale uma vez, no lugar do autenticador, se você perder o celular. Eles não serão mostrados de novo.</p>
    <ul class="lista">${codigos.map((x) => html`<li><code>${x}</code></li>`)}</ul><p><a class="botao" href="/">Já guardei</a></p>`)
})

// ---------- Equipe (só o dono) ----------
const soDono = async (c, next) => (c.get('usuario').papel === 'dono' ? next() : c.notFound())
contas.use('/usuarios', soDono); contas.use('/usuarios/*', soDono); contas.use('/historico', soDono)

const caixas = (marcadas = []) => html`<fieldset><legend>O que essa pessoa pode fazer</legend>${Object.entries(PERMISSOES).map(([k, n]) => html`<label class="linha"><input type="checkbox" name="p_${k}" value="1" ${marcadas.includes(k) ? 'checked' : ''}> ${n}</label>`)}</fieldset>`
const marcadas = (f) => Object.keys(PERMISSOES).filter((k) => f['p_' + k] === '1').join(',')
const provisoria = () => A.codigoAleatorio(16)
const mostrarSenha = (c, email, senha) => tela(c, 'Senha provisória', html`<h1>Senha provisória</h1><p>Entregue a ${email} por um canal seguro. Ela não será mostrada de novo.</p><p><code>${senha}</code></p><p><a href="/usuarios">Voltar</a></p>`)

// Mudanças na equipe pedem a senha do dono outra vez.
async function confirmarDono(c, f) {
  const u = c.get('usuario'), chave = `senha:${u.id}`
  if (await A.bloqueado(c.env, chave, 5)) return false
  const ok = await A.conferirSenha(String(f.minha || ''), u.senha, c.env.SEGREDO)
  if (!ok) await A.contarTentativa(c.env, chave)
  return ok
}

async function telaEquipe(c, erro, status) {
  const { results } = await db(c).prepare('SELECT * FROM usuarios ORDER BY papel, nome').all()
  return tela(c, 'Equipe', html`<h1>Equipe</h1>${aviso(erro)}
    <ul class="lista">${results.map((u) => html`<li>${u.papel === 'dono' ? html`<span>${u.nome} (${u.email})</span><span>dono</span>` : html`<a href="/usuarios/${u.id}">${u.nome} (${u.email})</a><span>${u.ativo ? 'ativo' : 'bloqueado'}</span>`}</li>`)}</ul>
    <h2>Convidar pessoa</h2><form method="post" action="/usuarios" class="form"><label>Nome<input name="nome" required maxlength="100"></label><label>E-mail<input type="email" name="email" required></label>
    ${caixas(['artigos'])}${campoSenha('minha', 'Sua senha, para confirmar')}<button class="botao">Criar acesso</button></form>`, status)
}
contas.get('/usuarios', (c) => telaEquipe(c))
contas.post('/usuarios', async (c) => {
  const f = await c.req.parseBody(), nome = limpo(f.nome), email = limpo(f.email).toLowerCase()
  if (!(await confirmarDono(c, f))) return telaEquipe(c, 'Sua senha não confere.', 400)
  if (!nome || !emailValido(email)) return telaEquipe(c, 'Confira o nome e o e-mail.', 400)
  if (await db(c).prepare('SELECT 1 FROM usuarios WHERE email=?').bind(email).first()) return telaEquipe(c, 'Esse e-mail já tem conta.', 400)
  const senha = provisoria()
  await db(c).prepare('INSERT INTO usuarios (nome,email,senha,permissoes,trocar_senha) VALUES (?,?,?,?,1)').bind(nome, email, await A.criarHash(senha, c.env.SEGREDO), marcadas(f)).run()
  await A.registrar(c.env, c.get('usuario').email, 'criou acesso', `${email}: ${marcadas(f)}`)
  return mostrarSenha(c, email, senha)
})

const membro = (c) => db(c).prepare("SELECT * FROM usuarios WHERE id=? AND papel='equipe'").bind(c.req.param('id')).first()
async function telaMembro(c, u, erro, status) {
  return tela(c, u.nome, html`<h1>${u.nome}</h1><p>${u.email}</p>${aviso(erro)}<form method="post" class="form">${caixas(u.permissoes.split(','))}
    <label class="linha"><input type="checkbox" name="ativo" value="1" ${u.ativo ? 'checked' : ''}> Acesso liberado</label>
    <label class="linha"><input type="checkbox" name="resetar" value="1"> Gerar senha provisória e refazer as duas etapas</label>
    ${campoSenha('minha', 'Sua senha, para confirmar')}<button class="botao">Salvar</button></form>`, status)
}
contas.get('/usuarios/:id', async (c) => { const u = await membro(c); return u ? telaMembro(c, u) : c.notFound() })
contas.post('/usuarios/:id', async (c) => {
  const u = await membro(c); if (!u) return c.notFound()
  const f = await c.req.parseBody()
  if (!(await confirmarDono(c, f))) return telaMembro(c, u, 'Sua senha não confere.', 400)
  const ativo = f.ativo === '1' ? 1 : 0
  await db(c).prepare('UPDATE usuarios SET permissoes=?, ativo=? WHERE id=?').bind(marcadas(f), ativo, u.id).run()
  // Qualquer mudança derruba as sessões abertas da pessoa.
  await db(c).prepare('DELETE FROM sessoes WHERE usuario_id=?').bind(u.id).run()
  await A.registrar(c.env, c.get('usuario').email, 'alterou acesso', `${u.email}: ${marcadas(f)}${ativo ? '' : ' (bloqueado)'}`)
  if (f.resetar === '1') {
    const senha = provisoria()
    await db(c).prepare("UPDATE usuarios SET senha=?, trocar_senha=1, totp=NULL, totp_ativo=0, codigos='' WHERE id=?").bind(await A.criarHash(senha, c.env.SEGREDO), u.id).run()
    return mostrarSenha(c, u.email, senha)
  }
  return c.redirect('/usuarios', 303)
})

contas.get('/historico', async (c) => {
  const { results } = await db(c).prepare('SELECT * FROM auditoria ORDER BY id DESC LIMIT 200').all()
  return tela(c, 'Histórico', html`<h1>Histórico</h1><p>Últimas 200 ações. Horários em UTC.</p>
    <ul class="lista">${results.map((r) => html`<li><span><strong>${r.quem}</strong> ${r.acao} ${r.detalhe}</span><small>${r.quando}</small></li>`)}</ul>`)
})

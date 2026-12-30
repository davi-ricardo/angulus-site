import { Hono } from 'hono'
import { secureHeaders } from 'hono/secure-headers'
import { bodyLimit } from 'hono/body-limit'
import { html } from 'hono/html'
import { publico } from './publico.js'
import { admin } from './admin.js'
import { contas } from './contas.js'
import { aparencia } from './aparencia.js'
import { editor } from './editor.js'
import { podeVerPainel } from './seguranca.js'
import { usuarioDaSessao } from './auth.js'
import { temaCss } from './config.js'
import { pagina } from './layout.js'

const naoEncontrado = (c) => c.html(pagina('Página não encontrada', html`<h1>Página não encontrada</h1><p><a href="/">Voltar ao início</a></p>`), 404)
const erro = (e, c) => { console.error(e); return c.text('Algo deu errado.', 500) }

// O site nunca pode ser colocado dentro de um quadro. O painel só dentro dele mesmo (o editor).
const comProtecoes = (painel, montar) => {
  const app = new Hono()
  app.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"], styleSrc: ["'self'"], scriptSrc: ["'self'"], fontSrc: ["'self'"],
      imgSrc: painel ? ["'self'", 'https:', 'data:'] : ["'self'", 'https:'],
      formAction: ["'self'"], baseUri: ["'none'"],
      frameSrc: painel ? ["'self'"] : ["'none'"], frameAncestors: painel ? ["'self'"] : ["'none'"],
    },
    xFrameOptions: painel ? 'SAMEORIGIN' : 'DENY',
    referrerPolicy: 'strict-origin-when-cross-origin',
  }))
  montar(app)
  app.notFound(naoEncontrado)
  app.onError(erro)
  return app
}

const sitePublico = comProtecoes(false, (app) => app.route('/', publico))

const ABERTAS = ['/entrar', '/configurar', '/tema.css']
const sitePainel = comProtecoes(true, (app) => {
  app.use(async (c, next) => {
    // Bloqueia formulários enviados por outros sites (CSRF).
    if (!['GET', 'HEAD'].includes(c.req.method) && c.req.header('origin') !== new URL(c.req.url).origin) return c.text('Proibido', 403)
    await next()
    if (c.req.path !== '/tema.css') c.header('Cache-Control', 'no-store')
  })
  app.use(async (c, next) => {
    const caminho = c.req.path
    if (ABERTAS.includes(caminho)) return next()
    const u = await usuarioDaSessao(c)
    if (!u) return c.redirect('/entrar', 303)
    c.set('usuario', u)
    // Ordem obrigatória: trocar senha provisória, depois ativar as duas etapas.
    if (caminho !== '/sair') {
      if (u.trocar_senha && caminho !== '/senha') return c.redirect('/senha', 303)
      if (!u.trocar_senha && !u.totp_ativo && caminho !== '/ativar-2fa') return c.redirect('/ativar-2fa', 303)
    }
    return next()
  })
  // Antes do login, pedidos pequenos. Depois, o suficiente para uma imagem.
  const pequeno = bodyLimit({ maxSize: 100 * 1024 }), grande = bodyLimit({ maxSize: 4 * 1024 * 1024 })
  app.use((c, next) => (ABERTAS.includes(c.req.path) ? pequeno(c, next) : grande(c, next)))
  app.get('/tema.css', temaCss)
  app.route('/', contas)
  app.route('/', aparencia)
  app.route('/', editor)
  app.route('/', admin)
})

export default {
  async fetch(req, env, ctx) {
    // O painel só existe no endereço dele. Fora dali, /admin e afins respondem 404 como uma página qualquer.
    return (await podeVerPainel(req, env)) ? sitePainel.fetch(req, env, ctx) : sitePublico.fetch(req, env, ctx)
  },
}

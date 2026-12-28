import { Hono } from 'hono'
import { secureHeaders } from 'hono/secure-headers'
import { bodyLimit } from 'hono/body-limit'
import { html } from 'hono/html'
import { publico } from './publico.js'
import { admin } from './admin.js'
import { quemEAdmin } from './seguranca.js'
import { pagina } from './layout.js'

const naoEncontrado = (c) => c.html(pagina('Página não encontrada', html`<h1>Página não encontrada</h1><p><a href="/">Voltar ao início</a></p>`), 404)
const erro = (e, c) => { console.error(e); return c.text('Algo deu errado.', 500) }

publico.notFound(naoEncontrado)
admin.notFound(naoEncontrado)
publico.onError(erro)
admin.onError(erro)

const comProtecoes = (app) => {
  const raiz = new Hono()
  raiz.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"], styleSrc: ["'self'"], scriptSrc: ["'self'"], fontSrc: ["'self'"],
      imgSrc: ["'self'"], formAction: ["'self'"], baseUri: ["'none'"], frameAncestors: ["'none'"],
    },
    referrerPolicy: 'strict-origin-when-cross-origin',
  }))
  raiz.route('/', app)
  raiz.notFound(naoEncontrado)
  raiz.onError(erro)
  return raiz
}

const sitePublico = comProtecoes(publico)

const painel = new Hono()
painel.use(async (c, next) => {
  // Bloqueia formulários enviados por outros sites (CSRF).
  if (!['GET', 'HEAD'].includes(c.req.method) && c.req.header('origin') !== new URL(c.req.url).origin) return c.text('Proibido', 403)
  c.set('email', c.env.email)
  await next()
  c.header('Cache-Control', 'no-store')
})
painel.use(bodyLimit({ maxSize: 100 * 1024 }))
painel.route('/', admin)
const sitePainel = comProtecoes(painel)

export default {
  async fetch(req, env, ctx) {
    // O painel só existe no endereço dele e para quem está autenticado.
    // Em qualquer outro caso, /admin e afins respondem 404 como uma página qualquer.
    const email = await quemEAdmin(req, env)
    return email ? sitePainel.fetch(req, { ...env, email }, ctx) : sitePublico.fetch(req, env, ctx)
  },
}

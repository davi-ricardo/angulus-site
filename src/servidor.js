// Ponto de partida na VPS (e no seu computador).
import { serve } from '@hono/node-server'
import { readFileSync, readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CAMINHO } from './midia.js'
import app from './index.js'
import { abrirBanco } from './banco.js'

const env = { ...process.env }
env.DB = abrirBanco(env.DADOS || 'dados', { exemplos: env.EXEMPLOS === 'sim' })

// Arquivos públicos: só os que existem na pasta, carregados na partida.
const TIPOS = { css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2' }
const pasta = new URL('../public/', import.meta.url)
const arquivos = new Map(readdirSync(pasta, { recursive: true }).map((n) => n.replaceAll('\\', '/')).filter((n) => TIPOS[n.split('.').pop()])
  .map((n) => ['/' + n, [readFileSync(new URL(n, pasta)), TIPOS[n.split('.').pop()]]]))

async function pedido(req) {
  const url = new URL(req.url)
  if (arquivos.has(url.pathname) && ['GET', 'HEAD'].includes(req.method)) {
    const [corpo, tipo] = arquivos.get(url.pathname)
    return new Response(corpo, { headers: { 'Content-Type': tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=300' } })
  }
  if (CAMINHO.test(url.pathname) && ['GET', 'HEAD'].includes(req.method)) {
    try {
      const corpo = await readFile(join(env.DADOS || 'dados', url.pathname))
      const ext = url.pathname.split('.').pop()
      return new Response(corpo, { headers: { 'Content-Type': `image/${ext === 'jpg' ? 'jpeg' : ext}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400' } })
    } catch {
      return new Response('Não encontrado', { status: 404 })
    }
  }
  if (url.pathname === '/saude') return new Response('ok')
  // Fora do seu computador, o visitante sempre chega por HTTPS (a Cloudflare termina o SSL).
  if (!url.hostname.endsWith('localhost')) url.protocol = 'https:'
  const corpo = ['GET', 'HEAD'].includes(req.method) ? undefined : req.body
  return app.fetch(new Request(url, { method: req.method, headers: req.headers, body: corpo, duplex: 'half' }), env)
}

const porta = Number(env.PORT) || 8787
const servidor = serve({ fetch: pedido, port: porta, hostname: env.HOST || '127.0.0.1' }, () => console.log(`Angulus no ar na porta ${porta}`))
for (const sinal of ['SIGTERM', 'SIGINT']) process.on(sinal, () => { servidor.close(); process.exit(0) })

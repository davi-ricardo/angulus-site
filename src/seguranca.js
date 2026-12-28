import { createRemoteJWKSet, jwtVerify } from 'jose'

let chaves, chavesDe

// Devolve o e-mail de quem pode usar o painel, ou null. Na dúvida, nega.
export async function quemEAdmin(req, env) {
  const { hostname } = new URL(req.url)
  if (!env.ADMIN_HOST || hostname !== env.ADMIN_HOST) return null

  // Atalho apenas para testes no seu computador.
  if (env.DEV_ADMIN === '1' && hostname.endsWith('localhost')) return 'dev@localhost'

  const token = req.headers.get('cf-access-jwt-assertion')
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !env.ADMIN_EMAILS) return null
  try {
    if (chavesDe !== env.ACCESS_TEAM_DOMAIN) {
      chaves = createRemoteJWKSet(new URL(`${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`))
      chavesDe = env.ACCESS_TEAM_DOMAIN
    }
    const { payload } = await jwtVerify(token, chaves, { issuer: env.ACCESS_TEAM_DOMAIN, audience: env.ACCESS_AUD })
    const permitidos = env.ADMIN_EMAILS.toLowerCase().split(',').map((e) => e.trim())
    const email = String(payload.email || '').toLowerCase()
    return email && permitidos.includes(email) ? email : null
  } catch {
    return null
  }
}

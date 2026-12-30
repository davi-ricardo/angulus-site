import { createRemoteJWKSet, jwtVerify } from 'jose'

let chaves, chavesDe

// Este pedido pode chegar até a tela de login do painel? Na dúvida, não.
// Cloudflare Access é uma segunda porta OPCIONAL: se ACCESS_AUD existir, passa a ser exigida.
export async function podeVerPainel(req, env) {
  const { hostname } = new URL(req.url)
  if (!env.ADMIN_HOST || hostname !== env.ADMIN_HOST) return false
  if (!env.SEGREDO || env.SEGREDO.length < 32) return false
  if (!env.ACCESS_AUD) return true

  const token = req.headers.get('cf-access-jwt-assertion')
  if (!token || !env.ACCESS_TEAM_DOMAIN) return false
  try {
    if (chavesDe !== env.ACCESS_TEAM_DOMAIN) {
      chaves = createRemoteJWKSet(new URL(`${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`))
      chavesDe = env.ACCESS_TEAM_DOMAIN
    }
    await jwtVerify(token, chaves, { issuer: env.ACCESS_TEAM_DOMAIN, audience: env.ACCESS_AUD })
    return true
  } catch {
    return false
  }
}

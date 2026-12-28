// Confere a validação do login (Cloudflare Access) com chaves de teste.
import http from 'node:http'
import assert from 'node:assert/strict'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import { quemEAdmin } from '../src/seguranca.js'

const par = await generateKeyPair('RS256'), outro = await generateKeyPair('RS256')
const jwk = { ...(await exportJWK(par.publicKey)), kid: 'k1', alg: 'RS256' }
const srv = http.createServer((q, r) => r.end(JSON.stringify({ keys: [jwk] }))).listen(0)
const time = `http://127.0.0.1:${srv.address().port}`
const env = { ADMIN_HOST: 'x.exemplo.com', ACCESS_TEAM_DOMAIN: time, ACCESS_AUD: 'app', ADMIN_EMAILS: 'davi@exemplo.com' }
const token = (email, { aud = 'app', chave = par.privateKey, exp = '5m' } = {}) =>
  new SignJWT({ email }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(time).setAudience(aud).setExpirationTime(exp).sign(chave)
const req = (t, host = 'x.exemplo.com') => new Request(`https://${host}/`, { headers: t ? { 'cf-access-jwt-assertion': t } : {} })
const bom = await token('davi@exemplo.com')

assert.equal(await quemEAdmin(req(bom), env), 'davi@exemplo.com')
for (const [nome, r, e] of [
  ['sem login', req(), env],
  ['outro endereço', req(bom, 'exemplo.com'), env],
  ['outro e-mail', req(await token('intruso@exemplo.com')), env],
  ['outro app', req(await token('davi@exemplo.com', { aud: 'z' })), env],
  ['assinatura falsa', req(await token('davi@exemplo.com', { chave: outro.privateKey })), env],
  ['vencido', req(await token('davi@exemplo.com', { exp: Math.floor(Date.now() / 1000) - 60 })), env],
  ['atalho de teste em produção', req(null), { ...env, DEV_ADMIN: '1' }],
  ['sem configuração', req(bom), {}],
]) { assert.equal(await quemEAdmin(r, e), null, nome); console.log('OK    negado:', nome) }
console.log('OK    login válido aceito')
srv.close()

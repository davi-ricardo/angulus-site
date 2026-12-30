// Senhas, verificação em duas etapas e sessões. Usa só a criptografia do próprio Worker.
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'

const enc = new TextEncoder()
export const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
const deb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const aleatorio = (n) => crypto.getRandomValues(new Uint8Array(n))
export const sha = async (t) => b64(await crypto.subtle.digest('SHA-256', enc.encode(t)))
const iguais = (a, b) => {
  let dif = a.length ^ b.length
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length || 0)
  return dif === 0
}

// ---------- Senhas ----------
const VOLTAS = 600000 // recomendação atual da OWASP para PBKDF2-SHA256
async function derivar(senha, sal, voltas, segredo) {
  // O SEGREDO fica fora do banco: quem copiar só o banco não consegue testar senhas.
  const hmac = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const base = await crypto.subtle.sign('HMAC', hmac, enc.encode(senha.normalize('NFKC')))
  const chave = await crypto.subtle.importKey('raw', base, 'PBKDF2', false, ['deriveBits'])
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: voltas }, chave, 256))
}
export async function criarHash(senha, segredo) {
  const sal = aleatorio(16)
  return `${VOLTAS}:${b64(sal)}:${await derivar(senha, sal, VOLTAS, segredo)}`
}
export async function conferirSenha(senha, guardado, segredo) {
  const [voltas, sal, hash] = (guardado || `${VOLTAS}:AAAAAAAAAAAAAAAAAAAAAA==:x`).split(':')
  return iguais(await derivar(senha, deb64(sal), Number(voltas), segredo), hash)
}
export const senhaFraca = (s) => (s.length < 12 ? 'A senha precisa ter pelo menos 12 caracteres.' : s.length > 200 ? 'Senha longa demais.' : new Set(s).size < 5 ? 'Use uma senha mais variada.' : '')

const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const codigoAleatorio = (n) => Array.from(aleatorio(n), (b) => LETRAS[b % LETRAS.length]).join('')

// ---------- Duas etapas (TOTP, o padrão dos aplicativos autenticadores) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const novoSegredoTotp = () => Array.from(aleatorio(32), (b) => B32[b % 32]).join('')
const deB32 = (s) => {
  const bits = [...s].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('')
  return Uint8Array.from(bits.match(/.{8}/g), (x) => parseInt(x, 2))
}
export async function totp(segredo, passo) {
  const msg = new Uint8Array(8)
  new DataView(msg.buffer).setUint32(4, passo)
  const k = await crypto.subtle.importKey('raw', deB32(segredo), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', k, msg))
  const i = h[19] & 15
  return String((((h[i] & 127) << 24) | (h[i + 1] << 16) | (h[i + 2] << 8) | h[i + 3]) % 1e6).padStart(6, '0')
}
// Devolve o "passo" do código aceito (para não valer duas vezes) ou 0.
export async function conferirTotp(segredo, codigo, ultimo) {
  const agora = Math.floor(Date.now() / 30000)
  for (const p of [agora - 1, agora, agora + 1]) if (p > ultimo && iguais(await totp(segredo, p), codigo)) return p
  return 0
}

const chaveAes = async (segredo) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('totp:' + segredo)), 'AES-GCM', false, ['encrypt', 'decrypt'])
export async function cifrar(texto, segredo) {
  const iv = aleatorio(12)
  return `${b64(iv)}:${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chaveAes(segredo), enc.encode(texto)))}`
}
export async function decifrar(valor, segredo) {
  const [iv, dados] = valor.split(':')
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deb64(iv) }, await chaveAes(segredo), deb64(dados)))
}

// ---------- Sessões ----------
const DURA = 12 * 3600, PARADA = 2 * 3600
const seguro = (c) => new URL(c.req.url).protocol === 'https:'
const nome = (c) => (seguro(c) ? '__Host-sessao' : 'sessao')
const agora = () => Math.floor(Date.now() / 1000)

export async function abrirSessao(c, usuarioId) {
  const token = b64(aleatorio(32))
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM sessoes WHERE expira<?').bind(agora()),
    c.env.DB.prepare('INSERT INTO sessoes (id,usuario_id,expira,visto) VALUES (?,?,?,?)').bind(await sha(token), usuarioId, agora() + DURA, agora()),
  ])
  setCookie(c, nome(c), token, { httpOnly: true, secure: seguro(c), sameSite: 'Strict', path: '/', maxAge: DURA })
}
export async function usuarioDaSessao(c) {
  const token = getCookie(c, nome(c))
  if (!token) return null
  const id = await sha(token), t = agora()
  const u = await c.env.DB.prepare('SELECT u.* FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.id=? AND s.expira>? AND s.visto>? AND u.ativo=1').bind(id, t, t - PARADA).first()
  if (u) await c.env.DB.prepare('UPDATE sessoes SET visto=? WHERE id=?').bind(t, id).run()
  return u
}
export async function fecharSessao(c) {
  const token = getCookie(c, nome(c))
  if (token) await c.env.DB.prepare('DELETE FROM sessoes WHERE id=?').bind(await sha(token)).run()
  deleteCookie(c, nome(c), { path: '/', secure: seguro(c) })
}

// ---------- Limite de tentativas ----------
const JANELA = 15 * 60
export async function bloqueado(env, chave, maximo) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM tentativas WHERE chave=? AND quando>?').bind(chave, agora() - JANELA).first()
  return r.n >= maximo
}
export const contarTentativa = (env, chave) => env.DB.batch([
  env.DB.prepare('DELETE FROM tentativas WHERE quando<?').bind(agora() - JANELA),
  env.DB.prepare('INSERT INTO tentativas (chave,quando) VALUES (?,?)').bind(chave, agora()),
])

export const registrar = (env, quem, acao, detalhe = '') =>
  env.DB.prepare('INSERT INTO auditoria (quem,acao,detalhe) VALUES (?,?,?)').bind(quem, acao, String(detalhe).slice(0, 300)).run()

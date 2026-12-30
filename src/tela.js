import { html } from 'hono/html'
import { pagina } from './layout.js'

export const PERMISSOES = {
  artigos: 'Escrever artigos', ferramentas: 'Editar ferramentas', produtos: 'Editar produtos e links de afiliado',
  grupos: 'Editar grupos da curadoria', publicar: 'Publicar (colocar no ar e mexer no que já está no ar)', aparencia: 'Mudar cores, cards e página inicial',
}
export const pode = (u, perm) => u.papel === 'dono' || u.permissoes.split(',').includes(perm)

export function tela(c, titulo, conteudo, status = 200) {
  const u = c.get('usuario')
  const menu = !u || u.trocar_senha || !u.totp_ativo ? [] : [
    ['Editor visual', '/editor'],
    ...['artigos', 'ferramentas', 'produtos', 'grupos'].filter((t) => pode(u, t)).map((t) => [t[0].toUpperCase() + t.slice(1), `/${t}`]),
    ...(pode(u, 'aparencia') ? [['Aparência', '/aparencia']] : []),
    ...(u.papel === 'dono' ? [['Equipe', '/usuarios'], ['Histórico', '/historico']] : []),
    ['Minha conta', '/conta'],
  ]
  return c.html(pagina(titulo, conteudo, { admin: true, menu }), status)
}
export const aviso = (t) => (t ? html`<p class="aviso" role="alert">${t}</p>` : '')
export const campoSenha = (nome, rotulo, auto = 'current-password') => html`<label>${rotulo}<input type="password" name="${nome}" autocomplete="${auto}" required maxlength="200"></label>`

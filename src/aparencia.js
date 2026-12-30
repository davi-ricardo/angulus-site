import { Hono } from 'hono'
import { html } from 'hono/html'
import { CORES, BLOCOS, PADRAO, TEXTOS, hex, lerConfig, gravarConfig } from './config.js'
import { registrar } from './auth.js'
import { tela, aviso, pode } from './tela.js'

export const aparencia = new Hono()
const luz = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
const contraste = (a, b) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05)
const PARES = [['texto', 'fundo'], ['texto', 'cartao'], ['suave', 'cartao'], ['sobreazul', 'azul'], ['link', 'fundo'], ['texto', 'painel'], ['texto', 'item']]
const problemas = (cores) => PARES.flatMap(([a, b]) => ['claro', 'escuro'].map((t, i) => (contraste(cores[a][i], cores[b][i]) < 4.5 ? `${CORES[a][0]} sobre ${CORES[b][0]} (tema ${t})` : null))).filter(Boolean)

const opcoes = (nome, lista, atual) => html`<select name="${nome}">${lista.map(([v, n]) => html`<option value="${v}" ${String(v) === String(atual) ? 'selected' : ''}>${n}</option>`)}</select>`

aparencia.use('/aparencia', async (c, next) => (pode(c.get('usuario'), 'aparencia') ? next() : c.notFound()))
aparencia.get('/aparencia', async (c) => {
  const cfg = await lerConfig(c.env), ruins = problemas(cfg.cores)
  return tela(c, 'Aparência', html`<h1>Aparência</h1>
    ${c.req.query('salvo') ? aviso('Salvo. Já está no site.') : ''}
    ${ruins.length ? aviso(`Atenção, pode ficar difícil de ler: ${ruins.join('; ')}.`) : ''}
    <form method="post" action="/aparencia" class="form">
      <h2 id="cores">Cores</h2><table><thead><tr><th>Onde</th><th>Claro</th><th>Escuro</th></tr></thead><tbody>
      ${Object.entries(CORES).map(([k, [n]]) => html`<tr><td>${n}</td>${[0, 1].map((i) => html`<td><input type="color" name="cor_${k}_${i}" value="${cfg.cores[k][i]}" aria-label="${n}, tema ${i ? 'escuro' : 'claro'}"></td>`)}</tr>`)}</tbody></table>
      <h2 id="cartoes">Cartões</h2>
      <label>Cartões por linha no computador${opcoes('colunas', [[2, '2'], [3, '3'], [4, '4']], cfg.colunas)}</label>
      <label>Cantos${opcoes('raio', [[0, 'Retos'], [8, 'Pouco arredondados'], [16, 'Arredondados'], [28, 'Bem arredondados']], cfg.raio)}</label>
      <label>Publicações na página inicial${opcoes('quantidade', [[2, '2'], [3, '3'], [4, '4'], [6, '6'], [8, '8']], cfg.quantidade)}</label>
      <h2 id="blocos">Blocos da página inicial</h2>
      ${cfg.blocos.map((b) => html`<fieldset><legend>${BLOCOS[b.id]}</legend>
        <label class="linha"><input type="checkbox" name="ver_${b.id}" value="1" ${b.visivel ? 'checked' : ''}> Mostrar</label>
        <label>Posição${opcoes(`ordem_${b.id}`, [1, 2, 3, 4].map((n) => [n, n]), b.ordem)}</label>
        ${b.id === 'destaque' ? '' : html`<label>Título<input name="titulo_${b.id}" value="${b.titulo}" required maxlength="60"></label>`}</fieldset>`)}
      <h2 id="rodape">Rodapé</h2>
      <label>Frase<input name="frase" value="${cfg.frase}" maxlength="150"></label>
      <label>Instagram (https)<input name="instagram" value="${cfg.instagram}" maxlength="200"></label>
      <label>Telegram (https)<input name="telegram" value="${cfg.telegram}" maxlength="200"></label>
      <h2 id="textos">Textos</h2>
      ${Object.entries(TEXTOS).map(([k, [n]]) => html`<label>${n}<textarea name="texto_${k}" rows="4">${cfg.textos[k]}</textarea></label>`)}
      <label>Página mostrada na prévia<select name="onde"><option value="">Início</option><option value="sobre">Sobre</option><option value="privacidade">Privacidade</option><option value="transparencia">Transparência</option></select></label>
      <div class="acoes"><button class="botao">Salvar e publicar</button><button class="ver" formaction="/previa/aparencia" formtarget="previa">Pré-visualizar</button></div>
    </form>
    <form method="post" action="/aparencia" class="form"><input type="hidden" name="restaurar" value="1"><label class="linha"><input type="checkbox" required> Quero voltar ao desenho original</label><button>Restaurar padrão</button></form>`)
})
// Lê e valida o formulário. Usada para salvar e para a prévia.
export function lerAparencia(f, atual) {
  if (f.restaurar === '1') return { ...PADRAO, textos: atual.textos }
  const um = (v, lista, padrao) => (lista.includes(String(v)) ? String(v) : padrao)
  const rede = (v) => (/^https:\/\/[^\s"'<>]+$/.test(String(v || '').trim()) ? String(v).trim().slice(0, 200) : '')
  return {
    frase: String(f.frase ?? '').slice(0, 150), instagram: rede(f.instagram), telegram: rede(f.telegram),
    colunas: um(f.colunas, ['2', '3', '4'], '3'), raio: um(f.raio, ['0', '8', '16', '28'], '16'), quantidade: um(f.quantidade, ['2', '3', '4', '6', '8'], '3'),
    cores: Object.fromEntries(Object.keys(CORES).map((k) => [k, [0, 1].map((i) => (hex(f[`cor_${k}_${i}`]) ? f[`cor_${k}_${i}`] : atual.cores[k][i]))])),
    blocos: PADRAO.blocos.map((b) => ({ id: b.id, visivel: f[`ver_${b.id}`] === '1', ordem: Number(um(f[`ordem_${b.id}`], ['1', '2', '3', '4'], String(b.ordem))), titulo: String(f[`titulo_${b.id}`] || b.titulo).slice(0, 60) })),
    textos: Object.fromEntries(Object.keys(TEXTOS).map((k) => [k, String(f[`texto_${k}`] || '').trim().slice(0, 10000) || atual.textos[k]])),
  }
}

aparencia.post('/aparencia', async (c) => {
  const f = await c.req.parseBody()
  await gravarConfig(c.env, lerAparencia(f, await lerConfig(c.env)))
  await registrar(c.env, c.get('usuario').email, f.restaurar === '1' ? 'restaurou a aparência' : 'mudou a aparência')
  return c.redirect('/aparencia?salvo=1', 303)
})

// Aparência e textos que o dono muda pelo painel. Os padrões são o desenho original.
export const CORES = {
  fundo: ['Fundo da página', '#F3F1EB', '#0D131B'],
  texto: ['Texto', '#0D131B', '#F3F1EB'],
  suave: ['Texto secundário', '#4A5362', '#A7B2C0'],
  cartao: ['Cartões', '#FFFFFF', '#16202E'],
  borda: ['Bordas', '#A7B2C0', '#3A475A'],
  azul: ['Cor principal (botões e cartão azul)', '#2563D9', '#2563D9'],
  sobreazul: ['Texto sobre a cor principal', '#FFFFFF', '#FFFFFF'],
  link: ['Links', '#1D4FB0', '#8BB4FF'],
  serie: ['Rótulos das séries', '#2563D9', '#8BB4FF'],
  painel: ['Fundo da curadoria e avisos', '#DCE6F8', '#1A2942'],
  item: ['Cartões dentro da curadoria', '#FFFFFF', '#0D131B'],
  destaque: ['Fundo do destaque', '#0D131B', '#16202E'],
  rodape: ['Fundo do rodapé', '#0D131B', '#080C12'],
}

export const BLOCOS = { destaque: 'Destaque', publicacoes: 'Últimas publicações', ferramentas: 'Caixa de Ferramentas', curadoria: 'Curadoria' }

export const TEXTOS = {
  sobre: ['Página Sobre', 'O Angulus é um projeto independente sobre tecnologia, conhecimento e cultura digital.'],
  privacidade: ['Política de privacidade', 'RASCUNHO. Antes de publicar, descreva quais dados são coletados, por quê e como pedir a exclusão (LGPD).'],
  transparencia: ['Transparência', 'Informamos em cada produto se ele foi testado ou apenas pesquisado.'],
  aviso: ['Aviso de afiliado', 'Alguns links são de afiliado: podemos receber comissão. Isso não define o que recomendamos.'],
}

export const PADRAO = {
  textos: Object.fromEntries(Object.entries(TEXTOS).map(([k, [, t]]) => [k, t])),
  frase: 'Diferentes perspectivas. Novas descobertas.',
  instagram: '', telegram: '',
  colunas: '3', raio: '16', quantidade: '3',
  blocos: Object.keys(BLOCOS).map((id, i) => ({ id, titulo: id === 'curadoria' ? 'Curadoria por necessidade' : BLOCOS[id], visivel: true, ordem: i + 1 })),
  cores: Object.fromEntries(Object.entries(CORES).map(([k, [, c, e]]) => [k, [c, e]])),
}

export const hex = (v) => /^#[0-9a-fA-F]{6}$/.test(v)

export async function lerConfig(env) {
  const linha = await env.DB.prepare("SELECT valor FROM config WHERE chave='site'").first()
  if (!linha) return PADRAO
  const salvo = JSON.parse(linha.valor)
  return { ...PADRAO, ...salvo, cores: { ...PADRAO.cores, ...salvo.cores }, textos: { ...PADRAO.textos, ...salvo.textos } }
}

export const gravarConfig = (env, cfg) =>
  env.DB.prepare("INSERT INTO config (chave,valor) VALUES ('site',?) ON CONFLICT(chave) DO UPDATE SET valor=excluded.valor")
    .bind(JSON.stringify(cfg)).run()

// Folha de estilo gerada a partir do banco. Só entram valores já validados.
export async function temaCss(c, visual) {
  const cfg = { ...(await lerConfig(c.env)), ...visual }
  const { results } = await c.env.DB.prepare("SELECT id, cor FROM grupos WHERE cor<>''").all()
  const vars = Object.keys(CORES)
    .filter((k) => cfg.cores[k]?.every(hex))
    .map((k) => `--${k}:light-dark(${cfg.cores[k][0]},${cfg.cores[k][1]})`)
  const css = `:root{${vars.join(';')};--raio:${Number(cfg.raio) || 0}px;--colunas:${Number(cfg.colunas) || 3}}`
    + results.filter((g) => hex(g.cor)).map((g) => `.grupo-${Number(g.id)}{border-top:6px solid ${g.cor}}`).join('')
  return c.body(css, 200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-cache' })
}

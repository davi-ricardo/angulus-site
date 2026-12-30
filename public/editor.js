// Liga a prévia ao formulário do editor. Sem este arquivo o painel continua funcionando.
(() => {
  const naGaveta = window.name === 'gaveta' && window.parent !== window
  if (naGaveta) document.documentElement.classList.add('na-gaveta')

  addEventListener('DOMContentLoaded', () => {
    const palco = document.querySelector('.palco')
    if (palco) {
      // Tela do editor: guarda a última página e a rolagem da prévia.
      const quadro = palco.querySelector('iframe')
      window.ultima = '/previa/'
      window.rolagem = 0
      quadro.addEventListener('load', () => {
        const w = quadro.contentWindow
        if (!/\/previa\/(rascunho|aparencia)/.test(w.location.pathname)) window.ultima = w.location.pathname + w.location.search
        if (window.rolagem) w.scrollTo(0, window.rolagem)
        window.rolagem = 0
      })
      document.querySelectorAll('[data-largura]').forEach((b) => b.addEventListener('click', () => {
        palco.dataset.tela = b.dataset.largura
        document.querySelectorAll('[data-largura]').forEach((x) => x.classList.toggle('ativo', x === b))
      }))
      return
    }
    if (!naGaveta) return
    const previa = () => parent.frames.previa
    if (new URLSearchParams(location.search).has('salvo')) previa().location.replace(parent.ultima)

    let espera
    const atualizar = (e) => {
      const botao = e.target.form?.querySelector('button.ver')
      if (!botao || e.target.type === 'password') return
      clearTimeout(espera)
      espera = setTimeout(() => {
        parent.rolagem = previa().scrollY
        e.target.form.requestSubmit(botao)
      }, 600)
    }
    document.addEventListener('input', atualizar)
    document.addEventListener('change', atualizar)
  })
})()

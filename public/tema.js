// Aplica o tema salvo antes de a página aparecer e liga o botão de troca.
(() => {
  const raiz = document.documentElement
  const ler = () => { try { return localStorage.getItem('tema') } catch { return null } }
  const salvo = ler()
  if (salvo === 'claro' || salvo === 'escuro') raiz.dataset.tema = salvo

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.troca-tema')) return
    const escuroAgora = raiz.dataset.tema
      ? raiz.dataset.tema === 'escuro'
      : matchMedia('(prefers-color-scheme: dark)').matches
    const novo = escuroAgora ? 'claro' : 'escuro'
    raiz.dataset.tema = novo
    try { localStorage.setItem('tema', novo) } catch {}
  })
})()

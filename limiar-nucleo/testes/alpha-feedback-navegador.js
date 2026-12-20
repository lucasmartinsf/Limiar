'use strict'

const { executar } = require('./alpha-ux01-navegador')

async function feedback() {
  const quadro = document.querySelector('iframe')
  const w = quadro.contentWindow
  const el = s => w.document.querySelector(s)
  const nota = s => el('#chat article:last-child .nota-alpha ' + s)
  const livre = () => !el('.ocupado') && !el('dialog[open]')
  const verificar = (condicao, nome) => { if (!condicao) throw Error(nome) }
  async function esperar(nome, condicao) {
    for (let i = 0; i < 250; i++) {
      if (condicao()) return
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    throw Error(nome)
  }
  const id = () => w.location.hash.slice(1)
  const ler = async () => (await fetch('/campanhas/' + id())).text()
  const abrir = async hash => {
    const doc = w.document
    w.location.hash = hash
    w.location.reload()
    await esperar('reabertura', () => w.document !== doc && livre() && (hash ? nota('summary') : el('#alpha select')))
  }
  async function nova() {
    await abrir('')
    el('#alpha select').value = 'nucleo-05r3'
    el('#alpha select').dispatchEvent(new Event('change'))
    el('#alpha input').click()
    el('#criar').click()
    await esperar('nova sessão', () => id() && livre())
    await falar(1)
  }
  async function falar(n) {
    el('#texto').value = 'Oi, Nara!'
    el('#mensagem').requestSubmit()
    await esperar('revisão', () => el('dialog[open] .ouro') && !el('.ocupado'))
    el('dialog .ouro').click()
    await esperar('diário', () => livre() && w.document.querySelectorAll('.nota-alpha').length === n)
  }
  async function editar() {
    nota('summary').click()
    await new Promise(resolve => setTimeout(resolve, 40))
    verificar(nota('textarea').maxLength === 300 && nota('select').length === 6, 'campos')
    verificar(w.document.documentElement.scrollWidth <= w.innerWidth, 'largura da página')
    verificar(el('#chat').scrollWidth <= el('#chat').clientWidth, 'largura do diário')
  }
  const salvar = (categoria, comentario) => {
    nota('select').value = categoria
    nota('textarea').value = comentario
    nota('form').requestSubmit()
    nota('form').requestSubmit()
    verificar(w.document.activeElement === nota('summary'), 'retorno do foco')
  }

  await nova()
  const primeira = id()
  const antes = await ler()
  const segredo = 'NOTA-LOCAL-314'
  await editar()
  nota('textarea').focus()
  nota('textarea').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  verificar(w.document.activeElement === nota('summary') && !el('.nota-alpha[open]'), 'Escape')
  await editar()
  salvar('autonomia', segredo)
  verificar(w.alphaFeedback.contar(id()).totais.autonomia === 1, 'duplicidade')
  verificar(antes === await ler(), 'alteração no servidor')
  verificar(!JSON.stringify(w.alpha.diagnostico()).includes(segredo), 'diagnóstico')
  await abrir(primeira)
  quadro.width = 375
  await esperar('tela pequena', () => w.innerWidth === 375)
  await editar()
  verificar(nota('textarea').value === segredo && nota('select').value === 'autonomia', 'persistência')
  salvar('interface', segredo)
  verificar(w.alphaFeedback.contar(id()).totais.autonomia === 0, 'categoria antiga')
  await falar(2)
  verificar(nota('summary').textContent === 'Marcar interação', 'pedido igual herdou marca')
  verificar(el('.nota-alpha summary').textContent.includes('Interface'), 'primeira marca perdida')
  await nova()
  verificar(primeira !== id() && !w.alphaFeedback.contar(id()).totais.interface, 'sessões misturadas')
  await editar()
  salvar('outro', '')
  const segunda = id()
  await abrir(primeira)
  el('.nota-alpha summary').click()
  el('.nota-alpha button:not(.ouro)').click()
  await abrir(primeira)
  verificar(!w.alphaFeedback.contar(id()).totais.interface, 'remoção')
  await abrir(segunda)
  verificar(w.alphaFeedback.contar(id()).totais.outro === 1, 'segunda sessão alterada')
  w.confirm = () => true
  el('.notas-alpha button').click()
  await abrir(segunda)
  verificar(!w.alphaFeedback.contar(id()).totais.outro, 'limpeza da sessão')
  // Falha transitória de leitura: a marcação já salva não some quando outra é gravada e volta a ser lida.
  await editar()
  salvar('narrativa', '')
  await falar(2)
  const leitura = w.Storage.prototype.getItem
  w.Storage.prototype.getItem = () => { throw Error('leitura') }
  await editar()
  salvar('interface', '')
  verificar(el('.notas-alpha .ressalva').textContent.includes('aba'), 'aviso de leitura')
  const parcial = w.alphaFeedback.contar(id())
  verificar(parcial.temporario && parcial.totais.narrativa === 1 && parcial.totais.interface === 1, 'contagem parcial')
  w.Storage.prototype.getItem = leitura
  verificar(!w.alphaFeedback.contar(id()).temporario, 'reconciliação')
  await abrir(segunda)
  const salvas = w.alphaFeedback.contar(id()).totais
  verificar(salvas.narrativa === 1 && salvas.interface === 1, 'marcação anterior perdida na falha de leitura')
  w.Storage.prototype.setItem = () => { throw Error('quota') }
  await editar()
  salvar('lentidao', segredo)
  verificar(el('.notas-alpha .ressalva').textContent.includes('aba'), 'aviso de falha')
  await falar(3)
  verificar(w.alphaFeedback.contar(id()).totais.lentidao === 1, 'memória temporária')
  return 'marcação, teclado, 960/375 px, privacidade, recarga, duas sessões, edição, exclusão, ' +
    'falha de leitura e de gravação'
}

executar(process.argv[2], feedback).catch(erro => {
  console.error(erro.message)
  process.exitCode = 1
})

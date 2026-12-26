'use strict'

const { executar } = require('./alpha-ux01-navegador')

async function relatorio() {
  const quadro = document.querySelector('iframe')
  const w = quadro.contentWindow
  const el = s => w.document.querySelector(s)
  const resumo = () => el('#relatorio-alpha')
  const livre = () => !el('.ocupado') && !el('dialog[open]')
  const id = () => w.location.hash.slice(1)
  const verificar = (ok, nome) => { if (!ok) throw Error(nome) }
  async function esperar(nome, condicao) {
    for (let i = 0; i < 350; i++) {
      if (condicao()) return
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    throw Error(nome)
  }
  function clicar(pai, nome) {
    const b = [...el(pai).querySelectorAll('button')].find(b => b.textContent.includes(nome))
    verificar(b && !b.disabled && !b.closest('[inert]'), nome)
    b.focus()
    verificar(w.document.activeElement === b, 'foco ' + nome)
    b.click()
  }
  async function abrir(hash) {
    const doc = w.document
    w.location.hash = hash
    w.location.reload()
    await esperar('reabertura', () => w.document !== doc && livre() && (hash ? resumo() : el('#alpha select')))
  }
  async function nova() {
    await abrir('')
    el('#alpha select').value = 'nucleo-05r3'
    el('#alpha select').dispatchEvent(new Event('change'))
    el('#alpha input').click()
    el('#criar').click()
    await esperar('nova sessão', () => id() && livre())
    verificar(!resumo(), 'resumo antes da parada')
  }
  function enviar(texto = 'Oi, Nara!') {
    el('#texto').value = texto
    el('#mensagem').requestSubmit()
  }
  function parar(pai = '#alpha') {
    clicar(pai, 'Parar sessão')
    clicar(pai, 'Confirmar parada')
  }
  async function baixar() {
    let arquivo, nome
    w.URL.createObjectURL = blob => {
      arquivo = blob
      return 'blob:teste'
    }
    w.HTMLAnchorElement.prototype.click = function () { nome = this.download }
    verificar(w.document.querySelectorAll('#relatorio-alpha').length === 1, 'resumo duplicado')
    verificar(w.document.documentElement.scrollWidth <= w.innerWidth, 'largura da página')
    clicar('#relatorio-alpha', 'Salvar resumo JSON')
    verificar(nome === 'resumo-alpha.json' && arquivo.type === 'application/json', 'download')
    const texto = await arquivo.text()
    const r = JSON.parse(texto)
    const chaves = ['formato', 'simulado', 'duracaoMs', 'chamadas', 'custoConfirmadoUSD', 'reservasRetidasUSD',
      'recibosPendentes', 'latenciaMedianaMs', 'latenciaMaximaMs', 'falhas', 'propostasRecusadas', 'respostasSemCartao',
      'bloqueiosAntesDoEnvio', 'marcacoesTemporarias', 'marcacoes']
    verificar(Object.keys(r).sort().join() === chaves.sort().join(), 'campos da exportação')
    const marcas = ['interpretacao', 'autonomia', 'narrativa', 'interface', 'lentidao', 'outro']
    verificar(Object.keys(r.marcacoes).sort().join() === marcas.sort().join(), 'campos das marcações')
    verificar(r.simulado && r.formato === 'limiar-alpha-resumo/1', 'formato')
    verificar(Object.values(r).filter(v => typeof v === 'string').length === 1, 'texto livre')
    verificar(![id(), 'NOTA-PRIVADA', 'Nara', 'Resposta quebrada'].some(s => texto.includes(s)), 'privacidade')
    return r
  }

  await nova()
  clicar('#alpha', 'Parar sessão')
  clicar('#alpha', 'Continuar sessão')
  verificar(!resumo() && !el('#alpha .parada'), 'cancelamento da parada')
  parar()
  await esperar('vazia', () => livre() && resumo())
  const vazio = await baixar()
  verificar(vazio.chamadas === 0 && vazio.custoConfirmadoUSD === 0 && vazio.latenciaMedianaMs === null, 'zero')
  verificar(resumo().textContent.includes('Sem dados'), 'latência ausente')

  quadro.width = 375
  await nova()
  enviar()
  await esperar('proposta', () => el('dialog[open] .ouro') && !el('.ocupado'))
  clicar('dialog[open]', 'Cancelar e editar')
  await esperar('recusa', livre)
  enviar()
  await esperar('revisão', () => el('dialog[open] .ouro') && !el('.ocupado'))
  el('dialog .ouro').click()
  await esperar('interação', () => livre() && el('.nota-alpha'))
  el('.nota-alpha summary').click()
  el('.nota-alpha select').value = 'autonomia'
  el('.nota-alpha textarea').value = 'NOTA-PRIVADA'
  el('.nota-alpha form').requestSubmit()
  enviar('Resposta quebrada')
  await esperar('falha do mock', () => livre() && el('#alpha .ressalva'))
  parar()
  await esperar('encerramento', () => livre() && resumo())
  const r = await baixar()
  verificar(r.chamadas === 3 && r.propostasRecusadas === 1 && r.falhas === 1, 'falha e cancelamento')
  verificar(r.marcacoes.autonomia === 1 && r.bloqueiosAntesDoEnvio === 0, 'contagens')
  await abrir(id())
  verificar(JSON.stringify(await baixar()) === JSON.stringify(r), 'recarga')
  el('.nota-alpha summary').click()
  el('.nota-alpha select').value = 'outro'
  el('.nota-alpha form').requestSubmit()
  const editado = await baixar()
  verificar(editado.marcacoes.autonomia === 0 && editado.marcacoes.outro === 1, 'atualização local')

  await nova()
  await fetch('/lento')
  enviar()
  await fetch('/iniciou', { signal: AbortSignal.timeout(5000) })
  parar('#atividade')
  await esperar('pendente', () => livre() && resumo()?.textContent.includes('Recibo pendente'))
  const antes = await baixar()
  verificar(antes.recibosPendentes === 1 && antes.reservasRetidasUSD === 0.001 && antes.falhas === 0, 'reserva')
  await abrir(id())
  await fetch('/liberar')
  await esperar('recibo após recarga', () => resumo() && !resumo().textContent.includes('Recibo pendente'))
  const final = await baixar()
  verificar(final.duracaoMs === antes.duracaoMs && final.chamadas === 1 && final.falhas === 0, 'duplicação')
  verificar(final.recibosPendentes === 0 && final.reservasRetidasUSD === 0 && final.custoConfirmadoUSD === 0.001,
    'recibo final')

  await nova()
  w.alphaRelatorio.mostrar = () => { throw Error('falha simulada') }
  parar()
  await esperar('falha isolada', () => livre() && el('#alpha').textContent.includes('Resumo indisponível'))
  verificar((await (await fetch('/campanhas/' + id())).json()).parada, 'parada não confirmada')
  await abrir(id())
  verificar((await baixar()).chamadas === 0, 'restauração')
  w.URL.createObjectURL = () => { throw Error('download bloqueado') }
  clicar('#relatorio-alpha', 'Salvar resumo JSON')
  verificar(resumo().textContent.includes('Não foi possível salvar'), 'falha ao salvar')
  w.Storage.prototype.getItem = () => { throw Error('armazenamento bloqueado') }
  w.alphaRelatorio.mostrar(await (await fetch('/campanhas/' + id())).json(), el('#alpha'))
  const indisponivel = await baixar()
  verificar(indisponivel.marcacoesTemporarias && indisponivel.marcacoes.outro === null, 'contagem desconhecida')
  return 'parada, vazio, recusa, falha, privacidade, recarga, recibo tardio, foco, 960/375 px'
}

executar(process.argv[2], relatorio).catch(erro => {
  console.error(erro.message)
  process.exitCode = 1
})

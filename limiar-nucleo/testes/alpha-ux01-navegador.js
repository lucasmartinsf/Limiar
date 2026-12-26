'use strict'

// ALPHA.UX.01 · usabilidade da sessão Alpha em Chromium headless, só com o mock e um diretório temporário.
// Uso: node limiar-nucleo/testes/alpha-ux01-navegador.js <caminho do Chromium>
const { once } = require('node:events')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const { servidor } = require('../servidor/alpha/http')

async function testar() {
  const jogo = document.querySelector('iframe')
  const doc = () => jogo.contentDocument
  const el = seletor => doc()?.querySelector(seletor)
  const todos = seletor => [...doc().querySelectorAll(seletor)]
  const barra = () => el('#alpha')?.textContent ?? ''
  const aberto = () => el('dialog[open]')
  const livre = () => !el('body.ocupado') && !aberto()
  const foco = () => doc().activeElement
  const falhar = nome => { throw Error(nome) }
  const esperar = async (nome, ok) => {
    for (let i = 0; i < 250; i++) {
      if (ok()) return
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    falhar(nome)
  }
  const pausa = n => new Promise(resolve => setTimeout(resolve, n))
  const clicar = (alvo, detail = 0) => alvo.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
  const tecla = (alvo, key) => alvo.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  const botaoTexto = (pai, texto) => [...pai.querySelectorAll('button')].find(b => b.textContent.includes(texto))
  const nova = async () => {
    jogo.contentWindow.location.hash = ''
    jogo.contentWindow.location.reload()
    await esperar('menu', () => el('#alpha select') && livre() && !el('#criar').hidden)
    const seletor = el('#alpha select')
    seletor.value = 'nucleo-05r2'
    seletor.dispatchEvent(new Event('change'))
    el('#alpha input').click()
    el('#criar').click()
    await esperar('criação', () => livre() && barra().includes('0/3 chamadas'))
  }
  const digitar = texto => {
    el('#texto').value = texto
    el('#texto').dispatchEvent(new Event('input'))
  }
  const enviar = async (texto, etapa) => {
    digitar(texto)
    el('#mensagem').requestSubmit()
    await esperar(etapa, () => aberto() && el('#etapa').textContent === etapa && !el('body.ocupado'))
  }
  const aprovar = async (chamadas) => {
    el('dialog .ouro').click()
    await esperar('aprovação', () => livre() && barra().includes(chamadas + '/3 chamadas'))
  }
  const checar = []

  // 1. Painel: modo, chamadas e saldo visíveis; telemetria recolhida. Contador do limite real de 500.
  await nova()
  const gaveta = el('#alpha details')
  if (!gaveta || gaveta.open) falhar('Telemetria deveria começar recolhida')
  if (!el('#alpha .resumo').textContent.match(/Simulação offline.*0\/3 chamadas.*Saldo US\$/)) falhar('Resumo')
  if (el('#alpha .resumo').textContent.includes('tokens')) falhar('Detalhes fora da gaveta')
  if (el('#contador').textContent !== '0/500 caracteres') falhar('Contador inicial')
  if (el('#texto').maxLength !== 500 || el('#texto').getAttribute('aria-describedby') !== 'contador') falhar('Campo')
  digitar('a'.repeat(460))
  if (!el('#contador').textContent.includes('460/500 caracteres · restam 40')) falhar('Contador perto do limite')
  if (el('#contador').dataset.alerta !== 'true') falhar('Alerta do contador')
  digitar('é'.repeat(500))
  if (!el('#contador').textContent.includes('500/500 caracteres · limite atingido')) falhar('Contador no limite')
  checar.push('painel e contador')

  // 2. Espera com tempo decorrido; parada com confirmação acessível; sucesso encerra o indicador.
  await fetch('/lento')
  digitar('Oi, Nara!')
  el('#mensagem').requestSubmit()
  await fetch('/iniciou', { signal: AbortSignal.timeout(5000) })
  await esperar('cronômetro', () => el('#atividade .tempo'))
  if (el('#atividade .tempo').getAttribute('aria-hidden') !== 'true') falhar('Segundos relidos pelo leitor')
  await esperar('tempo decorrido', () => /· [1-9]\d* s/.test(el('#atividade .tempo').textContent))
  const parar = botaoTexto(el('#atividade'), 'Parar sessão')
  if (!parar || parar.closest('[inert]') || !el('main').inert) falhar('Parada inacessível durante a espera')
  parar.click()
  const grupo = el('#atividade .parada')
  if (!grupo || foco()?.textContent !== 'Continuar sessão') falhar('Confirmação sem foco seguro')
  if (!botaoTexto(grupo, 'Confirmar parada') || grupo.closest('[inert]')) falhar('Confirmação inacessível')
  tecla(grupo, 'Escape')
  const retomado = botaoTexto(el('#atividade'), 'Parar sessão')
  if (el('#atividade .parada') || foco() !== retomado) falhar('Esc deveria desistir e devolver o foco')
  await fetch('/liberar')
  await esperar('revisão após espera', () => aberto() && el('#etapa').textContent === 'Conversa')
  if (el('#atividade').textContent || el('#atividade .tempo')) falhar('Indicador após sucesso')
  if (!el('#revisar').textContent.includes('Proposta do intérprete')) falhar('Revisão sem natureza de proposta')
  if (!el('#revisar').textContent.includes('Nada acontece no jogo até você confirmar')) falhar('Revisão sem aviso')
  checar.push('espera com tempo, Esc e sucesso')

  // 3. Cancelar e editar devolve o pedido ao campo, com foco e contador.
  botaoTexto(aberto(), 'Cancelar e editar').click()
  await esperar('cancelamento', () => livre() && el('#texto').value === 'Oi, Nara!' && barra().includes('1/3'))
  if (foco() !== el('#texto')) falhar('Foco após cancelar')
  if (el('#contador').textContent !== '9/500 caracteres') falhar('Contador após cancelar')

  // 4. Falha do intérprete após espera: indicador encerrado, rascunho e foco preservados.
  await fetch('/lento')
  digitar('Resposta quebrada')
  el('#mensagem').requestSubmit()
  await fetch('/iniciou', { signal: AbortSignal.timeout(5000) })
  await esperar('cronômetro na falha', () => el('#atividade .tempo'))
  await fetch('/liberar')
  await esperar('falha', () => livre() && barra().includes('2/3') && el('#alpha .ressalva'))
  if (el('#atividade').textContent) falhar('Indicador após falha')
  if (el('#texto').value !== 'Resposta quebrada' || foco() !== el('#texto')) falhar('Rascunho ou foco perdido')
  if (el('#contador').textContent !== '17/500 caracteres') falhar('Contador após falha')
  checar.push('falha com rascunho e foco')

  // 5. Detalhes e diagnóstico: aberto entre renderizações; só métricas e códigos.
  el('#alpha summary').click()
  await esperar('gaveta', () => el('#alpha details').open)
  if (!el('#alpha details').textContent.match(/Última chamada.*Latência.*Tokens.*Custo.*Falhas/)) falhar('Detalhes')
  const id = jogo.contentWindow.location.hash.slice(1)
  const texto = JSON.stringify(jogo.contentWindow.alpha.diagnostico())
  const proibidos = [id, 'Resposta quebrada', 'Oi, Nara', 'Lia', 'Nara', 'operacao', 'prompt', 'chave', 'revisao"',
    'versao', 'proposta"', 'texto', 'chat', 'estado', 'Falha do intérprete']
  for (const p of proibidos) if (!p || texto.includes(p)) falhar('Diagnóstico vaza ' + (p ? p.slice(0, 12) : 'id'))
  const d = JSON.parse(texto)
  const chaves = ['formato', 'modo', 'perfil', 'orcamento', 'sessao', 'ultima', 'telemetria']
  if (Object.keys(d).join() !== chaves.join()) falhar('Chaves do diagnóstico')
  if (d.modo !== 'mock' || d.orcamento.usadas !== 2 || d.sessao.erro !== 'FALHA_DO_INTERPRETE' ||
    d.telemetria.chamadas !== 2 || !/^[A-Z_]+$/.test(d.ultima.status)) falhar('Conteúdo do diagnóstico')
  botaoTexto(el('#alpha'), 'Copiar diagnóstico').click()
  await esperar('cópia', () => el('#alpha .copia'))
  const area = el('#alpha textarea.copia')
  if (area && JSON.stringify(JSON.parse(area.value)) !== texto) falhar('Cópia manual diferente')
  checar.push('diagnóstico ' + (area ? 'por cópia manual' : 'na área de transferência'))

  // 6. Parada no painel: Continuar desiste, duplo clique não confirma, Confirmar encerra.
  const pararPainel = () => botaoTexto(el('#alpha .acoes'), 'Parar sessão')
  pararPainel().click()
  if (foco()?.textContent !== 'Continuar sessão') falhar('Foco da confirmação no painel')
  botaoTexto(el('#alpha .parada'), 'Continuar sessão').click()
  if (el('#alpha .parada') || foco() !== pararPainel()) falhar('Continuar sessão')
  pararPainel().click()
  clicar(botaoTexto(el('#alpha .parada'), 'Confirmar parada'), 2)
  await pausa(200)
  if (barra().includes('Sessão encerrada') || el('body.ocupado')) falhar('Duplo clique confirmou a parada')
  clicar(botaoTexto(el('#alpha .parada'), 'Confirmar parada'), 1)
  await esperar('parada', () => livre() && barra().includes('Sessão encerrada'))
  if (!el('#alpha details').open) falhar('Gaveta fechou ao renderizar')
  checar.push('parada confirmada')

  // 7. Diário: proposta, execução e recusa distintas por texto e atributo.
  await nova()
  el('#texto').value = 'Quero voar.'
  el('#mensagem').requestSubmit()
  await esperar('direta', () => livre() && todos('#chat article').length === 1)
  await enviar('Pago o suborno.', 'Suborno')
  await aprovar(2)
  const natureza = () => el('#chat article:last-child')?.dataset.natureza
  const legenda = () => el('#chat article:last-child .natureza')?.textContent
  if (natureza() !== 'proposta' || legenda() !== 'Proposta · aguarda sua confirmação') falhar('Proposta no diário')
  const recusa = el('#chat article:first-child')
  const recusada = recusa.querySelector('.natureza')?.textContent === 'Recusada · nada mudou'
  if (recusa.dataset.natureza !== 'recusa' || !recusada) falhar('Recusa no diário')
  el('.proposta .ouro').click()
  await esperar('revisão da confirmação', () => aberto() && !el('body.ocupado'))
  el('dialog .ouro').click()
  await esperar('execução', () => livre() && natureza() === 'execucao')
  if (legenda() !== 'Executada pela mesa') falhar('Execução no diário')
  const vistos = todos('#chat article').map(a => a.dataset.natureza).join()
  if (vistos !== 'recusa,proposta,execucao') falhar('Sequência ' + vistos)
  checar.push('diário')
  return checar.join(', ')
}

async function executar(binario, cenario = testar) {
  if (!binario) throw Error('Informe o caminho do Chromium')
  const diretorio = mkdtempSync(path.join(tmpdir(), 'alpha-ux01-'))
  let lento = false
  let iniciou = Promise.withResolvers()
  let liberar = Promise.withResolvers()
  const app = servidor({ modo: 'mock', diretorio, mock: async req => {
    if (lento) {
      lento = false
      iniciou.resolve()
      await liberar.promise
      iniciou = Promise.withResolvers()
      liberar = Promise.withResolvers()
    }
    if (JSON.parse(req.prompt).texto === 'Resposta quebrada') return { output: { quebrada: true }, usage: {} }
    return { output: req.fixture, usage: { input_tokens: 10, output_tokens: 2 } }
  } })
  const [atender] = app.listeners('request')
  let terminar
  app.removeListener('request', atender)
  app.on('request', (req, res) => {
    if (req.url === '/lento') {
      lento = true
      return res.end()
    }
    if (req.url === '/iniciou') return iniciou.promise.then(() => res.end())
    if (req.url === '/liberar') {
      liberar.resolve()
      return res.end()
    }
    if (req.url === '/ensaio') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      return res.end(`<iframe width="960" height="700" src="/"></iframe><img src="/aguardar"><script>
        (${cenario})().then(r => document.title = 'OK ' + r, e => document.title = 'ERRO ' + e.message)
          .finally(() => fetch('/fim'))
      </script>`)
    }
    if (req.url === '/aguardar') {
      terminar = () => res.end()
      return
    }
    if (req.url === '/fim') {
      terminar()
      return res.end()
    }
    // Somente este ensaio pode enquadrar a página local na mesma origem.
    const definir = res.setHeader.bind(res)
    res.setHeader = (k, v) => definir(k, k === 'Content-Security-Policy'
      ? v.replace("frame-ancestors 'none'", "frame-ancestors 'self'") : v)
    atender(req, res)
  })
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  try {
    const { stdout } = await promisify(execFile)(binario, [
      '--headless', '--disable-background-networking', '--disable-sync', '--no-first-run', '--dump-dom',
      '--user-data-dir=' + path.join(diretorio, 'perfil'), 'http://127.0.0.1:' + app.address().port + '/ensaio'
    ], { timeout: 60000, windowsHide: true })
    const resultado = stdout.match(/<title>(.*?)<\/title>/)?.[1]
    if (!resultado?.startsWith('OK ')) throw Error(resultado ?? 'Sem resultado')
    console.log(resultado)
  } finally {
    liberar.resolve()
    app.close()
    app.closeAllConnections()
    await once(app, 'close')
    rmSync(diretorio, { recursive: true, force: true, maxRetries: 5 })
  }
}

module.exports = { executar }

if (require.main === module) executar(process.argv[2]).catch(erro => {
  console.error(erro.message.slice(0, 150))
  process.exitCode = 1
})

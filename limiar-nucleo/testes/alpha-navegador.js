'use strict'

// Teste explícito em Chromium headless. A página de teste só existe neste processo.
const { once } = require('node:events')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const { servidor } = require('../servidor/alpha/http')

async function testar() {
  const jogo = document.querySelector('iframe')
  const el = seletor => jogo.contentDocument?.querySelector(seletor)
  const barra = () => el('#alpha')?.textContent ?? ''
  const aberto = () => el('dialog[open]')
  const livre = () => !el('body.ocupado') && !aberto()
  const esperar = async (nome, ok) => {
    for (let i = 0; i < 200; i++) {
      if (ok()) return
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    throw Error(nome)
  }
  await esperar('configuração', () => el('#alpha select') && livre())
  const seletor = el('#alpha select')
  seletor.value = 'nucleo-05r2'
  seletor.dispatchEvent(new Event('change'))
  el('#alpha input').click()
  el('#criar').click()
  await esperar('criação', () => livre() && barra().includes('0/3'))
  const enviar = async (texto, tipo) => {
    el('#texto').value = texto
    el('#mensagem').requestSubmit()
    await esperar(tipo, () => aberto() && el('#etapa').textContent === tipo && !el('body.ocupado'))
  }
  await enviar('Oi, Nara!', 'Conversa')
  el('dialog button').click()
  await esperar('cancelamento', () => livre() && el('#texto').value === 'Oi, Nara!' && barra().includes('1/3'))
  await enviar('Tento persuadir Nara.', 'Persuasão')
  el('dialog .ouro').click()
  const pendente = () => livre() && el('#interacoes')?.textContent.includes('Rolar 1d')
  await esperar('confirmação', pendente)
  const anterior = jogo.contentDocument
  jogo.contentWindow.location.reload()
  await esperar('reabertura', () => jogo.contentDocument !== anterior && pendente() && barra().includes('2/3'))
  await enviar('Cancelo o teste.', 'Cancelamento do teste')
  el('dialog .ouro').click()
  await esperar('limite', () => livre() && barra().includes('3/3') && barra().includes('Saldo insuficiente')
    && el('#mensagem').inert && !pendente())
  el('#alpha button').click()
  // ALPHA.UX.01: a parada pede confirmação.
  el('#alpha .perigo').click()
  await esperar('parada', () => barra().includes('Sessão encerrada'))
  const post = async (rota, p) => {
    const r = await fetch(rota, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p)
    })
    if (!r.ok) throw Error('HTTP ' + r.status)
    return r.json()
  }
  const nova = { perfil: 'nucleo-05r2', autorizar: true, operacao: crypto.randomUUID(), revisao: 0, versao: 0 }
  const c = await post('/campanhas', nova)
  if ((await post('/campanhas', nova)).id !== c.id) throw Error('Sessão duplicada')
  const rota = '/campanhas/' + c.id + '/texto'
  const p = { operacao: crypto.randomUUID(), revisao: c.revisao, versao: c.versao, texto: 'Oi, Nara!' }
  const r = await post(rota, p)
  const retry = await post(rota, p)
  if (r.pendente.id !== retry.pendente.id || retry.orcamento.usadas !== 1) throw Error('Reenvio')
  const lenta = await post('/campanhas', { ...nova, operacao: crypto.randomUUID() })
  jogo.contentWindow.location.hash = lenta.id
  jogo.contentWindow.location.reload()
  await esperar('sessão lenta', () => livre() && barra().includes('0/3'))
  await fetch('/medir')
  el('#texto').value = 'Pedido lento'
  el('#mensagem').requestSubmit()
  await fetch('/iniciou', { signal: AbortSignal.timeout(5000) })
  const parar = el('#atividade button')
  if (!parar || parar.closest('[inert]') || !el('main').inert || !el('#campanhas').disabled) {
    throw Error('Durante a espera só a parada deve estar acessível')
  }
  parar.focus()
  const { x, y, width, height } = parar.getBoundingClientRect()
  const alvo = jogo.contentDocument.elementFromPoint(x + width / 2, y + height / 2)
  if (jogo.contentDocument.activeElement !== parar || !parar.contains(alvo)) throw Error('Parada inacessível')
  if (!el('#atividade').textContent.includes('cobrança')) throw Error('Aviso de cobrança ausente')
  parar.click()
  const confirmar = el('#atividade .perigo')
  confirmar.click()
  confirmar.click()
  const encerrada = () => livre() && barra().includes('Sessão encerrada') && barra().includes('1/3')
  await esperar('parada antes do recibo', () => encerrada() && barra().includes('RESERVADA'))
  await fetch('/liberar')
  await esperar('recibo após parada', () => encerrada() && barra().includes('OK'))
  const pagina = jogo.contentDocument
  jogo.contentWindow.location.reload()
  await esperar('parada persistente', () => jogo.contentDocument !== pagina && encerrada() && barra().includes('OK'))
  const salva = await (await fetch('/campanhas/' + lenta.id)).json()
  const contagem = await (await fetch('/contagem')).json()
  if (!salva.parada || salva.pendente || salva.revisao !== 1 || salva.orcamento.saldo !== 0.002 ||
    salva.ultima.custo !== 0.001 || contagem.paradas !== 1 || contagem.chamadas !== 1 || contagem.textos !== 1) {
    throw Error('Proposta tardia, custo incorreto ou operação duplicada')
  }
  return 'sessão, revisão, bloqueio, retry HTTP, parada durante a espera, recibo tardio e recarga'
}

async function executar(binario) {
  if (!binario) throw Error('Informe o caminho do Chromium')
  const diretorio = mkdtempSync(path.join(tmpdir(), 'alpha-browser-'))
  const iniciou = Promise.withResolvers()
  const liberar = Promise.withResolvers()
  const contagem = { chamadas: 0, paradas: 0, textos: 0 }
  let lenta = false
  const app = servidor({ modo: 'mock', diretorio, mock: async req => {
    if (JSON.parse(req.prompt).texto === 'Pedido lento') {
      contagem.chamadas++
      iniciou.resolve()
      await liberar.promise
    }
    return { output: req.fixture, usage: { input_tokens: 0, output_tokens: 0 } }
  } })
  const [atender] = app.listeners('request')
  let terminar
  app.removeListener('request', atender)
  app.on('request', (req, res) => {
    if (req.url === '/medir') {
      lenta = true
      return res.end()
    }
    if (req.url === '/iniciou') return iniciou.promise.then(() => res.end())
    if (req.url === '/liberar') {
      liberar.resolve()
      return res.end()
    }
    if (req.url === '/contagem') return res.end(JSON.stringify(contagem))
    if (lenta && req.method === 'POST') {
      if (req.url.endsWith('/parar')) contagem.paradas++
      if (req.url.endsWith('/texto')) contagem.textos++
    }
    if (req.url === '/ensaio') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      return res.end(`<iframe width="960" height="700" src="/"></iframe><img src="/aguardar"><script>
        (${testar})().then(r => document.title = 'OK ' + r, e => document.title = 'ERRO ' + e.message)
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
    ], { timeout: 30000, windowsHide: true })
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

executar(process.argv[2]).catch(erro => {
  console.error(erro.message.slice(0, 150))
  process.exitCode = 1
})

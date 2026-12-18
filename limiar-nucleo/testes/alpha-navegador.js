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
  return 'sessão, proposta, cancelamento, confirmação, reabertura, bloqueio, parada e retry HTTP'
}

async function executar(binario) {
  if (!binario) throw Error('Informe o caminho do Chromium')
  const diretorio = mkdtempSync(path.join(tmpdir(), 'alpha-browser-'))
  const app = servidor({ modo: 'mock', diretorio })
  const [atender] = app.listeners('request')
  let terminar
  app.removeListener('request', atender)
  app.on('request', (req, res) => {
    if (req.url === '/ensaio') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      return res.end(`<iframe src="/"></iframe><img src="/aguardar"><script>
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

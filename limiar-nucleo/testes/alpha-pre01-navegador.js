'use strict'

// ALPHA.PRE.01 · prontidão do menu Alpha em Chromium headless. Mock e ordens sintéticas em diretórios temporários.
// A chave é fictícia e nenhuma chamada ao intérprete acontece: o menu só lê o servidor local.
// Uso: node limiar-nucleo/testes/alpha-pre01-navegador.js <caminho do Chromium>
const { once } = require('node:events')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { randomUUID } = require('node:crypto')
const path = require('node:path')
const { servidor } = require('../servidor/alpha/http')

const chave = 'sintetica-pre01-nunca-enviada'
const ordem = extra => ({
  id: 'sintetica-pre01', versao: 'teste.1', emitida: Date.now() - 100, expira: Date.now() + 600000,
  modelo: 'openai/gpt-6-luna', tetoUSD: 1, chamadas: 12, endpoint: {
    tag: 'openai/flex', context_length: 8192, supported_parameters: ['structured_outputs', 'reasoning'],
    pricing: { prompt: 1e-6, completion: 2e-6, request: 0.001, input_cache_read: 1e-6, input_cache_write: 2e-6,
      internal_reasoning: 3e-6 }
  }, ...extra
})

// Executado dentro da página de ensaio. Recebe o nome do cenário.
async function testar(cenario) {
  const jogo = document.querySelector('iframe')
  const el = seletor => jogo.contentDocument?.querySelector(seletor)
  const todos = seletor => [...jogo.contentDocument.querySelectorAll(seletor)]
  const faixa = () => el('#alpha')?.textContent ?? ''
  const livre = () => !el('body.ocupado') && !el('dialog[open]')
  const falhar = nome => { throw Error(nome) }
  const esperar = async (nome, ok) => {
    for (let i = 0; i < 250; i++) {
      if (ok()) return
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    falhar(nome)
  }
  const escolher = valor => {
    el('#alpha select').value = valor
    el('#alpha select').dispatchEvent(new Event('change'))
  }
  const consentir = () => el('#alpha input[type=checkbox]').click()
  const consentimento = () => el('#alpha label')
  const pronto = () => !el('#criar').disabled
  const focavel = alvo => alvo && !alvo.disabled && !alvo.closest('[hidden], [inert]') && alvo.tabIndex >= 0
  await esperar('menu', () => el('#alpha .prontidao') && livre() && !el('#criar').hidden)
  const prontidao = el('#alpha .prontidao').textContent
  const linhas = todos('#alpha .perfis li')
  const opcoes = [...el('#alpha select').options].slice(1)
  if (el('#alpha select').getAttribute('aria-describedby') !== 'prontidao') falhar('Seletor sem descrição')
  if (faixa().includes('sintetica-pre01')) falhar('Identificador da ordem exposto')
  const checar = []

  if (cenario === 'mock') {
    if (!prontidao.includes('Modo · Simulação offline') || !prontidao.includes('até 3 chamadas · teto de US$')) {
      falhar('Modo e limites do mock')
    }
    const reserva = /Reserva de US\$.0,001 por chamada/
    if (linhas.length !== 3 || !linhas.every(l => reserva.test(l.textContent))) {
      falhar('Reserva por perfil')
    }
    // Perfil bloqueado pelo servidor (resposta interceptada): motivo e próximo passo com a opção desabilitada.
    const bloqueada = opcoes.find(o => o.value === 'nucleo-05r2')
    if (!bloqueada?.disabled || !bloqueada.textContent.endsWith(' · bloqueado')) falhar('Opção bloqueada')
    const linha = linhas[1]
    if (!linha.classList.contains('bloqueado') ||
      !linha.textContent.includes('Bloqueado pelo servidor · Saldo insuficiente. O teto não cobre a reserva')) {
      falhar('Motivo do perfil bloqueado')
    }
    const livres = !el('#alpha select').disabled && !prontidao.includes('Nenhum intérprete liberado')
    if (!livres) falhar('Outros perfis livres')
    if (!consentimento().hidden || pronto()) falhar('Consentimento antes da escolha')
    checar.push('mock com perfil bloqueado')

    // Troca de perfil após consentimento: o consentimento cai e o botão volta a bloquear.
    escolher('nucleo-05r3')
    const nota = /^Simular offline · até 3 chamadas, teto de .* reserva/
    if (consentimento().hidden || !nota.test(consentimento().textContent)) {
      falhar('Nota do consentimento')
    }
    if (!linhas[0].classList.contains('escolhido')) falhar('Perfil escolhido sem destaque')
    if (!focavel(el('#alpha select')) || !focavel(el('#alpha input[type=checkbox]'))) falhar('Teclado no menu')
    consentir()
    if (!pronto() || !focavel(el('#criar'))) falhar('Consentimento não liberou o início')
    escolher('nucleo-05r2i')
    if (el('#alpha input[type=checkbox]').checked || pronto()) falhar('Troca manteve o consentimento')
    if (linhas[0].classList.contains('escolhido') || !linhas[2].classList.contains('escolhido')) falhar('Destaque')
    consentir()
    escolher('')
    if (!consentimento().hidden || pronto() || el('#alpha input[type=checkbox]').checked) falhar('Sem perfil')
    escolher('nucleo-05r2i')
    consentir()
    el('#criar').click()
    await esperar('criação', () => livre() && el('#alpha .resumo'))
    if (!el('#alpha details').textContent.includes('nucleo-05r2i')) falhar('Sessão com perfil errado')
    checar.push('troca de perfil após consentimento')
  }

  if (cenario === 'liberado') {
    if (!prontidao.includes('Modo · OpenRouter, com chamadas reais e cobradas.')) falhar('Modo real')
    if (!prontidao.includes('até 12 chamadas · teto de US$')) falhar('Limites')
    if (linhas.length !== 1 || !linhas[0].textContent.includes('GPT-6 Luna (principal) · nucleo-05r3 · low')) {
      falhar('Perfil configurado')
    }
    if (!/Reserva de US\$.0,0\d+ por chamada/.test(linhas[0].textContent)) falhar('Reserva')
    const local = 'Liberado pelo servidor local · disponibilidade do OpenRouter não verificada'
    if (!linhas[0].textContent.includes(local)) {
      falhar('Disponibilidade local e remota')
    }
    escolher('nucleo-05r3')
    const nota = /^Autorizar OpenRouter · até 12 chamadas, teto de US\$.1 e reserva de US\$/
    if (!nota.test(consentimento().textContent)) {
      falhar('Nota do consentimento real')
    }
    if (pronto()) falhar('Início sem consentimento')
    consentir()
    if (!pronto()) falhar('Consentimento real')
    checar.push('perfil liberado')
  }

  if (['autorizacao', 'saldo', 'limite'].includes(cenario)) {
    const motivo = {
      autorizacao: 'Autorização ou tarifa inválida. O operador confere a ordem (ordem.js) e o ambiente do servidor',
      saldo: 'Saldo insuficiente. O teto não cobre a reserva de uma chamada.',
      limite: 'Limite de chamadas. A ordem não permite chamadas.'
    }[cenario]
    if (linhas.length !== 1 || !linhas[0].textContent.includes('Bloqueado pelo servidor · ' + motivo)) falhar('Motivo')
    if (!opcoes[0].disabled || !el('#alpha select').disabled) falhar('Seletor deveria estar desabilitado')
    if (!prontidao.includes('Nenhum intérprete liberado para novas sessões')) falhar('Aviso geral')
    if (!consentimento().hidden || pronto()) falhar('Consentimento com tudo bloqueado')
    if (!/Reserva de US\$.0,0\d+ por chamada/.test(linhas[0].textContent)) falhar('Reserva com bloqueio')
    checar.push('bloqueio ' + cenario)
  }

  if (cenario === 'autorizacao') {
    // A sessão criada antes do bloqueio continua acessível pelo menu, sem consentimento novo.
    const salva = el('#lista button')
    if (el('#salvas').hidden || !salva) falhar('Sessão salva inacessível')
    salva.click()
    await esperar('retomada', () => livre() && el('#alpha .resumo'))
    if (!faixa().includes('Autorização ou tarifa inválida') || !el('#mensagem').inert) falhar('Sessão bloqueada')
    checar.push('sessão salva acessível')
  }
  return checar.join(', ')
}

const cenarios = [
  { nome: 'mock', modo: 'mock' },
  { nome: 'liberado', modo: 'openrouter', ordem: ordem(), chave: true },
  { nome: 'autorizacao', modo: 'openrouter', ordem: ordem(), chave: false, sessao: true },
  { nome: 'saldo', modo: 'openrouter', ordem: ordem({ tetoUSD: 0.01 }), chave: true },
  { nome: 'limite', modo: 'openrouter', ordem: ordem({ chamadas: 0 }), chave: true }
]

async function ensaiar(binario, c) {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'alpha-pre01-'))
  const app = servidor({ modo: c.modo, ordem: c.ordem, diretorio })
  const [atender] = app.listeners('request')
  let terminar
  app.removeListener('request', atender)
  app.on('request', (req, res) => {
    if (req.url === '/ensaio') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      return res.end(`<iframe width="960" height="700" src="/"></iframe><img src="/aguardar"><script>
        (${testar})(${JSON.stringify(c.nome)}).then(r => document.title = 'OK ' + r,
          e => document.title = 'ERRO ' + e.message).finally(() => fetch('/fim'))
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
    const definir = res.setHeader.bind(res)
    res.setHeader = (k, v) => definir(k, k === 'Content-Security-Policy'
      ? v.replace("frame-ancestors 'none'", "frame-ancestors 'self'") : v)
    if (c.modo === 'mock' && req.method === 'GET' && req.url === '/campanhas') {
      // Estado misto sintético: o servidor bloqueia um dos perfis do mock.
      const fim = res.end.bind(res)
      res.end = corpo => {
        const dados = JSON.parse(corpo)
        dados.perfis[1].bloqueio = 'Saldo insuficiente'
        return fim(JSON.stringify(dados))
      }
    }
    atender(req, res)
  })
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  const origem = 'http://127.0.0.1:' + app.address().port
  try {
    if (c.sessao) {
      process.env.LIMIAR_OPENROUTER_KEY = chave
      const corpo = { operacao: randomUUID(), revisao: 0, versao: 0, perfil: 'nucleo-05r3', autorizar: true }
      const r = await fetch(origem + '/campanhas', { method: 'POST', body: JSON.stringify(corpo),
        headers: { origin: origem, 'content-type': 'application/json' } })
      if (!r.ok) throw Error('Sessão prévia não criada')
    }
    if (c.chave) process.env.LIMIAR_OPENROUTER_KEY = chave
    else delete process.env.LIMIAR_OPENROUTER_KEY
    const { stdout } = await promisify(execFile)(binario, [
      '--headless', '--disable-background-networking', '--disable-sync', '--no-first-run', '--dump-dom',
      '--user-data-dir=' + path.join(diretorio, 'perfil'), origem + '/ensaio'
    ], { timeout: 60000, windowsHide: true })
    const resultado = stdout.match(/<title>(.*?)<\/title>/)?.[1]
    if (!resultado?.startsWith('OK ')) throw Error(c.nome + ': ' + (resultado ?? 'Sem resultado'))
    if (stdout.includes(chave)) throw Error(c.nome + ': chave exposta')
    console.log(resultado)
  } finally {
    app.close()
    app.closeAllConnections()
    await once(app, 'close')
    rmSync(diretorio, { recursive: true, force: true, maxRetries: 5 })
  }
}

async function executar(binario) {
  if (!binario) throw Error('Informe o caminho do Chromium')
  const ambiente = { chave: process.env.LIMIAR_OPENROUTER_KEY, url: process.env.LIMIAR_OPENROUTER_URL }
  const original = globalThis.fetch
  // Só o servidor local deste ensaio. Qualquer outro destino falha antes de sair do processo.
  globalThis.fetch = (url, ...resto) => String(url).startsWith('http://127.0.0.1:')
    ? original(url, ...resto) : Promise.reject(Error('rede proibida'))
  delete process.env.LIMIAR_OPENROUTER_URL
  try {
    for (const c of cenarios) await ensaiar(binario, c)
  } finally {
    globalThis.fetch = original
    for (const [nome, valor] of [['LIMIAR_OPENROUTER_KEY', ambiente.chave], ['LIMIAR_OPENROUTER_URL', ambiente.url]]) {
      if (valor === undefined) delete process.env[nome]
      else process.env[nome] = valor
    }
  }
}

executar(process.argv[2]).catch(erro => {
  console.error(erro.message.slice(0, 200))
  process.exitCode = 1
})

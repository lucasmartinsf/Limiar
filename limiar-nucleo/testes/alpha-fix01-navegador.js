'use strict'

// Uso: node limiar-nucleo/testes/alpha-fix01-navegador.js <Chromium> [pasta de capturas]
// Chrome DevTools Protocol local para Enter real, medidas de layout e capturas sem dados de perfil.
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const fs = require('node:fs/promises')
const path = require('node:path')
const { setTimeout: pausa } = require('node:timers/promises')
const { DatabaseSync } = require('node:sqlite')
const assert = require('node:assert/strict')
const { temporario } = require('./temporario')
const { servidor } = require('../servidor/alpha/http')

async function esperar(nome, ok, limite = 6000) {
  const fim = Date.now() + limite
  do {
    if (await ok()) return
    await pausa(40)
  } while (Date.now() < fim)
  throw Error('Tempo esgotado em ' + nome)
}

async function navegador(binario, perfil, testar) {
  const chrome = spawn(binario, [
    '--headless', '--no-first-run', '--disable-background-networking', '--disable-sync', '--disable-extensions',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--proxy-server=http://127.0.0.1:1',
    '--proxy-bypass-list=127.0.0.1', '--user-data-dir=' + perfil, '--remote-debugging-port=0', 'about:blank'
  ], { windowsHide: true, stdio: 'ignore' })
  const saiu = once(chrome, 'exit')
  try {
    const arquivo = path.join(perfil, 'DevToolsActivePort')
    let porta
    await esperar('Chrome', async () => {
      porta = (await fs.readFile(arquivo, 'utf8').catch(() => '')).split('\n')[0].trim()
      return porta
    })
    const alvos = await (await fetch('http://127.0.0.1:' + porta + '/json/list')).json()
    const canal = new WebSocket(alvos.find(a => a.type === 'page').webSocketDebuggerUrl)
    await once(canal, 'open')
    let id = 0
    const pedidos = new Map()
    canal.onmessage = evento => {
      const r = JSON.parse(evento.data)
      const p = pedidos.get(r.id)
      if (!p) return
      pedidos.delete(r.id)
      if (r.error) p.reject(Error(r.error.message))
      else p.resolve(r.result)
    }
    function enviar(method, params = {}) {
      const p = Promise.withResolvers()
      pedidos.set(++id, p)
      canal.send(JSON.stringify({ id, method, params }))
      return p.promise
    }
    await testar(enviar)
    await enviar('Browser.close')
    await saiu
  } finally {
    if (chrome.exitCode === null) chrome.kill()
    await saiu
  }
}

async function executar(binario, capturas) {
  if (!binario) throw Error('Informe o executável do Chromium')
  const { diretorio, remover } = await temporario()
  if (capturas) await fs.mkdir(capturas, { recursive: true })
  let espera, app, porta, disco
  const posts = []
  let consultas = 0
  const sql = instrucao => {
    const db = new DatabaseSync(path.join(diretorio, 'mock', 'sessoes.sqlite'))
    try { db.exec(instrucao) } finally { db.close() }
  }
  async function iniciar() {
    app = servidor({ modo: 'mock', diretorio, mock: async req => {
      if (espera) {
        espera.iniciou = true
        await espera.promise
      }
      if (disco) sql("CREATE TRIGGER falhar BEFORE UPDATE ON sessoes BEGIN SELECT RAISE(ABORT,'teste'); END")
      const tx = JSON.parse(req.prompt).texto
      if (tx === 'Resposta quebrada') return { output: {} }
      if (tx === 'Quem é você?' || tx.startsWith('Procuro sinais')) return { output: { primeiro: { acao: 'falar', alvo: 'nara', detalhe: null }, segundo: null, excedente: false } }
      return { output: req.fixture }
    } })
    app.prependListener('request', req => {
      if (req.method === 'POST') posts.push(req.url.split('/').at(-1))
      else if (req.url.startsWith('/campanhas/')) consultas++
    })
    app.listen(porta || 0, '127.0.0.1')
    await once(app, 'listening')
    porta = app.address().port
  }
  const fechar = () => new Promise(resolve => app.close(resolve))
  const liberar = () => { espera?.resolve(); espera = null }
  const falhas = []
  async function caso(nome, teste) {
    try {
      await teste()
      console.log('OK', nome)
    } catch (erro) {
      console.error('FALHA', nome, erro.message.slice(0, 130))
      falhas.push(nome)
    } finally { liberar() }
  }
  await iniciar()
  const base = 'http://127.0.0.1:' + porta + '/'
  async function testar(cdp) {
    async function js(expression) {
      const r = await cdp('Runtime.evaluate', { expression, returnByValue: true })
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || 'Erro no navegador')
      return r.result.value
    }
    const pronto = (nome, expr) => esperar(nome, () =>
      js('!document.querySelector(".ocupado") && !!(' + expr + ')').catch(() => false))
    const botao = s => js('document.querySelector(' + JSON.stringify(s) + ').click()')
    const revisao = () => pronto('revisão', 'document.querySelector("dialog[open] .ouro")')
    const livre = () => pronto('diário', '!document.querySelector("dialog[open]")')
    const ler = async () => (await fetch(base + 'campanhas/' + await js('location.hash.slice(1)'))).json()
    const tela = (width, height) => cdp('Emulation.setDeviceMetricsOverride',
      { width, height, deviceScaleFactor: 1, mobile: false })
    async function foto(nome) {
      if (!capturas) return
      const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 84 })
      await fs.writeFile(path.join(capturas, nome + '.jpg'), Buffer.from(data, 'base64'))
    }
    async function nova() {
      await cdp('Page.navigate', { url: base })
      await pronto('menu', 'document.querySelector("#alpha select") && !location.hash')
      await js('el("alpha").querySelector("select").value="nucleo-05r3"')
      await js('el("alpha").querySelector("select").dispatchEvent(new Event("change"))')
      await botao('#alpha input')
      await botao('#criar')
      await pronto('sessão', 'location.hash && document.querySelector("#interacoes button")')
      posts.length = 0
    }
    async function recarregar() {
      await js('window.anterior = true')
      await cdp('Page.reload')
      await pronto('reabertura', '!window.anterior && document.querySelector("#alpha .chamadas")')
    }
    async function enter() {
      for (const type of ['keyDown', 'keyUp']) {
        await cdp('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13,
          ...(type === 'keyDown' && { text: '\r' }) })
      }
    }
    async function escrever(texto) {
      await js('el("texto").focus()')
      await cdp('Input.insertText', { text: texto })
      await enter()
    }
    async function confirmar() {
      await revisao()
      await js('document.querySelector("dialog .ouro").focus()')
      await enter()
      await livre()
    }
    async function marcar() {
      await botao('.nota-alpha summary')
      await pausa(80)
      await js('document.querySelector(".nota-alpha form").requestSubmit()')
    }
    async function reter(texto) {
      espera = Promise.withResolvers()
      await escrever(texto)
      await esperar('retenção', () => espera.iniciou)
    }
    await tela(1366, 768)
    await caso('Enter em sequência, cancelamento e contador', async () => {
      await nova()
      await escrever('Oi, Nara!')
      await confirmar()
      const foco = await js('document.activeElement.id')
      for (const key of 'Quem é você?') {
        await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key })
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key })
      }
      await enter()
      await revisao()
      console.log('Foco e pedidos', foco || 'fora do campo', posts)
      assert.deepEqual(posts, ['texto', 'aprovar', 'texto'])
      assert.equal(foco, 'texto')
      await botao('dialog .decisoes button')
      await livre()
      assert.ok(await js('document.activeElement === el("texto") && el("contador").textContent.startsWith("12/")'))
      const v = await ler()
      assert.equal(v.chat.length, 1)
      assert.equal(v.telemetria.chamadas, 2)
    })
    await caso('etapa composta, diálogo seguinte e pendência', async () => {
      await nova()
      await escrever('Pago a Nara e atravesso.')
      await confirmar()
      await botao('.proposta button')
      await revisao()
      await botao('dialog .ouro')
      await pronto('segunda revisão', 'document.querySelector("dialog[open] small")?.textContent.includes("Etapa 2")')
      assert.ok(await js('document.activeElement === document.querySelector("dialog .decisoes button")'))
      await confirmar()
      assert.equal(await js('document.activeElement.id'), 'texto')
      assert.equal((await ler()).personagem.local, 'patio')
      await nova()
      await escrever('Tento persuadir Nara.')
      await confirmar()
      assert.ok(await js('document.activeElement === document.querySelector("#interacoes button.ouro")'))
    })
    for (const [largura, altura] of [[1366, 768], [390, 844], [360, 800]]) {
      await caso('leitura, espera e erro ' + largura, async () => {
        await tela(largura, altura)
        await nova()
        await escrever('Oi, Nara!')
        await confirmar()
        await marcar()
        const longo = 'Procuro sinais na neve e observo as pegadas. '.repeat(11).slice(0, 499)
        await escrever(longo)
        await confirmar()
        await pausa(650)
        const foco = await js('document.activeElement.id')
        const medidas = () => js(`(() => {
          const rect = s => document.querySelector(s).getBoundingClientRect()
          const c = rect('#chat'), r = rect('#chat article:last-child .resposta'), b = rect('#fim')
          return { altura: c.height, inicio: Math.round(r.top - c.top), fim: Math.round(r.bottom - c.top),
            sobreposto: b.height > 0 && b.top < c.bottom && b.bottom > c.top,
            horizontal: document.documentElement.scrollWidth > innerWidth || el('chat').scrollWidth > c.width }
        })()`)
        const m = await medidas()
        await foto('diario-' + largura)
        await js('el("chat").scrollTop=0')
        await pausa(120)
        const topo = await medidas()
        await foto('historico-' + largura)
        await botao('#fim')
        await pausa(600)
        assert.ok(await js('el("fim").hidden'))
        await reter('Resposta quebrada')
        await pausa(140)
        await foto('espera-' + largura)
        const esperaOk = await js(`(() => {
          const a = el('atividade').getBoundingClientRect()
          return a.bottom <= innerHeight && a.top >= 0 && ['.saldo','.chamadas'].every(s=>{
            const b = document.querySelector('#alpha '+s).getBoundingClientRect()
            return b.bottom <= a.top || b.top >= a.bottom || b.left >= a.right || b.right <= a.left
          }) && !el('atividade').querySelector('button').closest('[inert]') &&
            document.documentElement.scrollWidth <= innerWidth
        })()`)
        liberar()
        await pronto('falha', 'document.querySelector("#alpha .ressalva") && !document.querySelector("dialog[open]")')
        await pausa(500)
        await foto('erro-' + largura)
        console.log(largura, m, 'sobreposição no histórico', topo.sobreposto, 'espera livre', esperaOk)
        assert.ok(m.inicio >= -1 && m.inicio < m.altura - 60 && !m.horizontal, 'início fora do diário')
        assert.ok(!topo.sobreposto && !m.sobreposto && esperaOk, 'controles sobrepostos')
        assert.equal(foco, 'texto')
        assert.equal(await js('el("texto").value'), 'Resposta quebrada')
        assert.ok(!(await medidas()).horizontal)
        // Sonda de geometria para uma resposta maior que o diário, sem mexer na campanha.
        await js(`document.querySelector('#chat article:last-child .texto').textContent = 'Resposta longa. '.repeat(180)
          acompanhar(el('chat'), false)`)
        const extensa = await medidas()
        assert.ok(extensa.inicio >= -1 && extensa.inicio <= 16 && extensa.fim > extensa.altura)
      })
    }

    await caso('recarga durante interpretação e proposta persistida', async () => {
      await nova()
      await escrever('Oi, Nara!')
      await confirmar()
      await marcar()
      await reter('Quem é você?')
      await recarregar()
      await js('el("texto").value="Rascunho"; el("texto").dispatchEvent(new Event("input"))')
      await botao('.nota-alpha summary')
      await pausa(60)
      await js('document.querySelector(".nota-alpha textarea").value="Nota local"')
      const antes = consultas
      liberar()
      await revisao()
      assert.equal(consultas - antes, 1)
      assert.equal(await js('el("texto").value'), 'Rascunho')
      assert.equal(await js('document.querySelector(".nota-alpha textarea").value'), 'Nota local')
      assert.ok(await js('el("alpha").textContent.includes("2/3") && !el("alpha").textContent.includes("RESERVADA")'))
      await recarregar()
      await revisao()
      assert.ok(await js('document.querySelector(".nota-alpha summary").textContent.includes("Marcada")'))
      assert.equal((await ler()).chat.length, 1)
      assert.deepEqual(posts, ['texto', 'aprovar', 'texto'])
    })
    await caso('falha após recarga e bloqueio por limite', async () => {
      await nova()
      await reter('Resposta quebrada')
      await recarregar()
      liberar()
      await pronto('falha recuperada', '!el("mensagem").inert && document.querySelector("#alpha .ressalva")')
      assert.deepEqual(posts, ['texto'])
      for (let i = 0; i < 2; i++) {
        await escrever('Oi, Nara!')
        await confirmar()
      }
      assert.ok(await js('el("mensagem").inert && document.activeElement !== el("texto")'))
    })
    await caso('parada na retomada e recibo tardio', async () => {
      await nova()
      await reter('Oi, Nara!')
      await recarregar()
      await botao('#alpha .acoes button')
      await pausa(2200)
      await botao('#alpha .perigo')
      await pronto('encerramento', 'document.querySelector("#relatorio-alpha")')
      liberar()
      await pronto('liquidação', '!el("alpha").textContent.includes("RESERVADA")')
      assert.deepEqual(posts, ['texto', 'parar'])
      assert.equal((await ler()).chat.length, 0)
      assert.ok(await js('!document.querySelector("dialog[open]") && el("mensagem").inert'))
    })
    await caso('GET anterior à parada não reabre a proposta', async () => {
      await nova()
      await reter('Oi, Nara!')
      await recarregar()
      // Atrasar a entrega do GET já respondido, sem alterar seu conteúdo nem o POST de parada.
      await js(`window.liberacao = Promise.withResolvers()
        const buscar = window.fetch
        window.fetch = async (...args) => {
          const r = await buscar(...args)
          if (!args[1]?.method) {
            window.retido = true
            await window.liberacao.promise
          }
          return r
        }`)
      liberar()
      await pronto('GET em trânsito', 'window.retido')
      await botao('#alpha .acoes button')
      await botao('#alpha .perigo')
      await pronto('parada', 'el("relatorio-alpha")')
      await js('window.liberacao.resolve()')
      await pausa(200)
      assert.ok(await js('el("relatorio-alpha") && !document.querySelector("dialog[open]")'))
      assert.deepEqual(posts, ['texto', 'parar'])
    })
    await caso('troca de campanha antes do recibo', async () => {
      await nova()
      await reter('Oi, Nara!')
      await recarregar()
      await botao('#campanhas')
      await pronto('menu', 'document.querySelector("#alpha select")')
      await nova()
      const id = await js('location.hash')
      liberar()
      await pausa(2400)
      assert.ok(await js('!document.querySelector("dialog[open]")'))
      assert.equal(await js('location.hash'), id)
      assert.equal((await ler()).telemetria.chamadas, 0)
    })
    await caso('reinício sem recibo, consultas limitadas e atualização manual', async () => {
      await nova()
      disco = true
      await escrever('Oi, Nara!')
      await pronto('erro de escrita', '!el("aviso").hidden')
      disco = false
      sql('DROP TRIGGER falhar')
      await fechar()
      await iniciar()
      const antes = consultas
      await recarregar()
      await esperar('fim das consultas', () => js('document.querySelector("#alpha .atualizar")?.hidden === false'),
        85000)
      await pausa(2200)
      assert.equal(consultas - antes, 31)
      await botao('#alpha .atualizar')
      await pausa(2200)
      assert.equal(consultas - antes, 32)
      assert.deepEqual(posts, ['texto'])
      const v = await ler()
      assert.equal(v.telemetria.retido, 0.001)
      assert.equal(v.telemetria.custo, 0)
      assert.equal(v.chat.length, 0)
      assert.ok(await js('el("mensagem").inert && !document.querySelector("dialog[open]")'))
    })
  }
  try {
    await navegador(binario, path.join(diretorio, 'perfil'), testar)
    assert.equal(falhas.length, 0, falhas.join(', '))
  } finally {
    liberar()
    await fechar()
    await remover()
  }
}

executar(process.argv[2], process.argv[3]).catch(erro => {
  console.error(erro.message)
  process.exitCode = 1
})

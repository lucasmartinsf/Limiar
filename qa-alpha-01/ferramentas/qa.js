'use strict'
// QA.ALPHA.01 · percurso visual do Alpha em modo mock. Ferramenta temporária, fora da árvore.
// Uso: node qa.js <url> <pasta> <largura> <altura> <toque:0|1>
const { chromium } = require('playwright')
const fs = require('node:fs')
const [url, pasta, w, h, toque] = [process.argv[2], process.argv[3], +process.argv[4], +process.argv[5], process.argv[6] === '1']
fs.mkdirSync(pasta, { recursive: true })
const longo = 'Lia ajeita o capuz contra a neve, observa as tochas tremulando sobre a muralha e, ' +
  'antes de responder qualquer coisa, tenta entender por que o sino toca a cada uivo; ela pergunta a Nara ' +
  'há quanto tempo os lobos rondam a fortaleza, quem mais passou pelo portão naquela noite, se a estalagem ' +
  'ainda tem quartos livres e se alguém da guarda poderia acompanhá-la até o pátio sem levantar suspeitas.'
const log = { viewport: `${w}x${h}`, toque, console: [], bloqueadas: [], estados: {}, foco: {}, download: null }

// Métricas de layout executadas na página.
function medir(minAlvo) {
  const vw = innerWidth, vh = innerHeight
  const visivel = e => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden]')
  }
  const nome = e => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ' "' +
    (e.getAttribute('aria-label') || e.textContent || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 32) + '"')
  const interativos = [...document.querySelectorAll('button, a[href], input, select, textarea, summary, [tabindex="0"]')]
    .filter(visivel).filter(e => !e.closest('[inert]') || true)
  const doc = document.scrollingElement
  const fora = [...document.querySelectorAll('body *')].filter(visivel).filter(e => {
    const r = e.getBoundingClientRect()
    return r.right > vw + 1 || r.left < -1
  }).filter(e => !e.closest('svg')).map(nome).slice(0, 8)
  const pequenos = interativos.filter(e => e.id !== 'chat').map(e => [e, e.getBoundingClientRect()])
    .filter(([, r]) => r.height < minAlvo || r.width < minAlvo)
    .map(([e, r]) => nome(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))
  const cortados = [...document.querySelectorAll('body *')].filter(visivel).filter(e => {
    const s = getComputedStyle(e)
    const oculta = /hidden|clip/.test(s.overflowX + s.overflowY) && !/auto|scroll/.test(s.overflowX + s.overflowY)
    return oculta && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) && e.textContent.trim()
  }).map(nome).slice(0, 8)
  const caixas = interativos.filter(e => e.id !== 'chat' && !e.closest('#chat')).map(e => [e, e.getBoundingClientRect()])
  const sobrepostos = []
  for (let i = 0; i < caixas.length; i++) {
    for (let j = i + 1; j < caixas.length; j++) {
      const [a, ra] = caixas[i], [b, rb] = caixas[j]
      if (a.contains(b) || b.contains(a)) continue
      const x = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)
      const y = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)
      if (x > 2 && y > 2) sobrepostos.push(nome(a) + ' × ' + nome(b))
    }
  }
  const textos = [...document.querySelectorAll('body *')].filter(visivel)
    .filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
  const minimo = Math.min(...textos.map(e => parseFloat(getComputedStyle(e).fontSize)))
  const pequenosTexto = [...new Set(textos.filter(e => parseFloat(getComputedStyle(e).fontSize) < 12).map(nome))].slice(0, 6)
  const chat = document.getElementById('chat')
  const rc = chat && visivel(chat) ? chat.getBoundingClientRect() : null
  const visivelChat = rc ? Math.max(0, Math.min(rc.bottom, vh) - Math.max(rc.top, 0)) : null
  return {
    larguraDoc: doc.scrollWidth, alturaDoc: doc.scrollHeight, rolagemHorizontal: doc.scrollWidth > vw,
    fora, pequenos, cortados, sobrepostos: sobrepostos.slice(0, 8), fonteMinima: minimo, pequenosTexto,
    diario: rc && { topo: Math.round(rc.top), altura: Math.round(rc.height), visivelNaTela: Math.round(visivelChat),
      rolavel: chat.scrollHeight > chat.clientHeight }
  }
}

;(async () => {
  const b = await chromium.launch()
  const opcoes = { viewport: { width: w, height: h }, deviceScaleFactor: 2, acceptDownloads: true }
  if (toque) Object.assign(opcoes, { isMobile: true, hasTouch: true })
  const ctx = await b.newContext(opcoes)
  let atraso = 0, falhar = false
  await ctx.route('**/*', async r => {
    const u = new URL(r.request().url())
    if (u.hostname !== '127.0.0.1') { log.bloqueadas.push(u.hostname); return r.abort() }
    const texto = r.request().method() === 'POST' && /\/campanhas\/[a-f0-9]{64}\/texto$/.test(u.pathname)
    if (texto && falhar) {
      falhar = false
      return r.fulfill({ status: 500, contentType: 'application/json', body: '{"erro":"falha_interna"}' })
    }
    if (texto && atraso) { const t = atraso; atraso = 0; await new Promise(f => setTimeout(f, t)) }
    return r.continue()
  })
  const p = await ctx.newPage()
  p.on('console', m => { if (m.type() !== 'log') log.console.push(m.type() + ': ' + m.text().slice(0, 160)) })
  p.on('pageerror', e => log.console.push('pageerror: ' + e.message.slice(0, 160)))
  const livre = () => p.waitForFunction(() => !document.body.classList.contains('ocupado'), null, { timeout: 10000 })
  const minAlvo = toque ? 44 : 24
  let n = 0
  async function estado(nome, opcoesFoto = {}) {
    await p.waitForTimeout(350)
    const arquivo = `${String(++n).padStart(2, '0')}-${nome}.jpg`
    await p.screenshot({ path: `${pasta}/${arquivo}`, type: 'jpeg', quality: 78, fullPage: opcoesFoto.inteira ?? true })
    if (opcoesFoto.tela) {
      await p.screenshot({ path: `${pasta}/${String(n).padStart(2, '0')}-${nome}-tela.jpg`, type: 'jpeg', quality: 78 })
    }
    log.estados[nome] = { arquivo, ...(await p.evaluate(medir, minAlvo)) }
  }
  async function tabular(nome, vezes) {
    await p.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0) })
    await p.locator('body').click({ position: { x: 2, y: 2 } }).catch(() => {})
    const ordem = []
    for (let i = 0; i < vezes; i++) {
      await p.keyboard.press('Tab')
      ordem.push(await p.evaluate(() => {
        const e = document.activeElement
        if (!e || e === document.body) return 'body'
        const s = getComputedStyle(e), r = e.getBoundingClientRect()
        const indicador = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
        const dentro = r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth
        return e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ' "' +
          (e.getAttribute('aria-label') || e.textContent || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 28) +
          '"' + (indicador ? '' : ' [SEM INDICADOR]') + (dentro ? '' : ' [FORA DA TELA]')
      }))
    }
    log.foco[nome] = ordem
  }

  await p.goto(url)
  await p.waitForSelector('#alpha .prontidao')
  await estado('menu-prontidao')
  await tabular('menu', 6)
  await p.selectOption('#alpha select', 'nucleo-05r3')
  await p.check('#alpha input[type=checkbox]')
  await estado('menu-consentimento')
  await p.click('#criar')
  await livre()
  await estado('sessao-inicio')
  await tabular('sessao', 22)

  // Espera simulada: o pedido fica retido no navegador por 4 s antes de chegar ao servidor.
  await p.fill('#texto', 'Oi, Nara!')
  atraso = 4000
  await p.press('#texto', 'Enter')
  await p.waitForTimeout(2300)
  await estado('espera-simulada', { inteira: false })
  await livre()
  await p.waitForSelector('#revisar[open]')
  await estado('revisao-curta', { inteira: false })
  await p.getByRole('button', { name: 'Confirmar etapa' }).click()
  await livre()
  await estado('diario-curto', { tela: true })
  await p.locator('.nota-alpha summary').last().click()
  await estado('marcacao-aberta', { tela: true })
  await p.locator('.nota-alpha[open] select').selectOption('interface')
  await p.locator('.nota-alpha[open] textarea').fill('Nota sintética de teste.')
  await p.getByRole('button', { name: 'Salvar marcação' }).click()
  await estado('marcacao-salva', { tela: true })

  await p.fill('#texto', longo)
  await estado('texto-longo-digitado', { inteira: false })
  await p.press('#texto', 'Enter')
  await livre()
  await p.waitForSelector('#revisar[open]')
  await estado('revisao-longa', { inteira: false })
  await p.getByRole('button', { name: 'Confirmar etapa' }).click()
  await livre()
  await estado('diario-longo', { tela: true })

  // Erro simulado: o navegador recebe HTTP 500 sem que o pedido chegue ao servidor.
  await p.fill('#texto', 'Quem é você?')
  falhar = true
  await p.press('#texto', 'Enter')
  await livre().catch(() => {})
  await estado('erro-simulado', { tela: true })
  await p.locator('button:visible', { hasText: 'Tentar de novo' }).first().click()
  await livre()
  await p.waitForSelector('#revisar[open]')
  await p.getByRole('button', { name: 'Cancelar e editar' }).click()
  await livre()
  await estado('cancelada-limite', { tela: true })

  await p.reload()
  await p.waitForSelector('#alpha')
  await livre()
  await estado('recarga', { tela: true })
  await p.getByRole('button', { name: 'Parar sessão' }).click()
  await estado('parada-pedida', { inteira: false })
  await p.getByRole('button', { name: 'Continuar sessão' }).click()
  await estado('parada-cancelada', { inteira: false })
  await p.getByRole('button', { name: 'Parar sessão' }).click()
  await p.getByRole('button', { name: 'Confirmar parada' }).click()
  await livre()
  await p.waitForSelector('[aria-label="Resumo da sessão"]')
  await estado('resumo', { tela: true })
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }),
    p.getByRole('button', { name: /Salvar resumo/ }).click()])
  const caminho = pasta + '/resumo.json'
  await d.saveAs(caminho)
  const json = JSON.parse(fs.readFileSync(caminho, 'utf8'))
  log.download = { nome: d.suggestedFilename(), chaves: Object.keys(json),
    contemTextoDoJogador: JSON.stringify(json).includes('Nara') || JSON.stringify(json).includes('capuz') }
  await estado('exportado', { inteira: false })
  await tabular('resumo', 8)
  fs.writeFileSync(pasta + '/medidas.json', JSON.stringify(log, null, 1))
  await b.close()
  console.log('ok', pasta)
})().catch(e => { fs.writeFileSync(pasta + '/medidas.json', JSON.stringify(log, null, 1)); console.error('FALHA', e.message.slice(0, 300)); process.exitCode = 1 })

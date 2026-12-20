'use strict'
// Recarga com a revisão aberta: a mesma proposta deve voltar, sem novo envio e sem consumo de chamada.
const { chromium } = require('playwright')
;(async () => {
  const [url, w, h, foto] = [process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]]
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, deviceScaleFactor: 2 })
  const posts = []
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.hostname !== '127.0.0.1') return r.abort()
    if (r.request().method() === 'POST') posts.push(u.pathname.replace(/[a-f0-9]{64}/, '<id>'))
    return r.continue()
  })
  const p = await ctx.newPage()
  const livre = () => p.waitForFunction(() => !document.body.classList.contains('ocupado'))
  const sessao = () => p.evaluate(async () => {
    const lista = await (await fetch('/campanhas')).json()
    const c = await (await fetch('/campanhas/' + lista.campanhas[0])).json()
    return { pendente: c.pendente?.id?.slice(0, 12) ?? null, revisao: c.revisao, versao: c.versao,
      chamadas: c.orcamento?.usadas ?? null, diario: c.chat.length }
  })
  const tela = () => p.evaluate(() => ({ revisaoAberta: !!document.querySelector('#revisar[open]'),
    cabecalho: document.querySelector('#revisar small')?.textContent ?? null,
    faixa: document.querySelector('#alpha').innerText.split('\n').slice(0, 3).join(' · ') }))
  await p.goto(url); await p.waitForSelector('#alpha .prontidao')
  await p.selectOption('#alpha select', 'nucleo-05r3'); await p.check('#alpha input[type=checkbox]'); await p.click('#criar'); await livre()
  await p.fill('#texto', 'Quero entrar na fortaleza.'); await p.press('#texto', 'Enter'); await livre()
  await p.waitForSelector('#revisar[open]')
  const antes = { servidor: await sessao(), tela: await tela() }
  posts.length = 0
  await p.reload(); await p.waitForSelector('#alpha'); await livre(); await p.waitForTimeout(500)
  const depois = { servidor: await sessao(), tela: await tela(), postsNaRecarga: [...posts] }
  await p.screenshot({ path: foto, type: 'jpeg', quality: 78 })
  console.log(JSON.stringify({ viewport: w + 'x' + h, antes, depois }, null, 1))
  const ok = antes.servidor.pendente && antes.servidor.pendente === depois.servidor.pendente &&
    antes.servidor.revisao === depois.servidor.revisao && antes.servidor.versao === depois.servidor.versao &&
    antes.tela.faixa === depois.tela.faixa && depois.tela.revisaoAberta && depois.postsNaRecarga.length === 0
  console.log(ok ? 'APROVADO: mesma proposta, mesma revisão e versão, mesmo contador, 0 POST na recarga' : 'REPROVADO')
  if (!ok) process.exitCode = 1
  await b.close()
})().catch(e => { console.error('FALHA', e.message.slice(0, 200)); process.exit(1) })

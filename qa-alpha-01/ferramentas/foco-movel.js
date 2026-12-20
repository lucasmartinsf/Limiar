'use strict'
const { chromium } = require('playwright')
;(async () => {
  const [url, w, h, texto] = [process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]]
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800 })
  await ctx.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort())
  const p = await ctx.newPage()
  const livre = () => p.waitForFunction(() => !document.body.classList.contains('ocupado'))
  await p.goto(url); await p.waitForSelector('#alpha .prontidao')
  await p.selectOption('#alpha select', 'nucleo-05r3'); await p.check('#alpha input[type=checkbox]'); await p.click('#criar'); await livre()
  const estado = rot => p.evaluate(rot => {
    const r = document.getElementById('chat').getBoundingClientRect(), u = document.querySelector('#chat article:last-child .resposta')
    const ru = u?.getBoundingClientRect(), chat = document.getElementById('chat').getBoundingClientRect()
    const resp = ru ? Math.max(0, Math.min(ru.bottom, chat.bottom, innerHeight) - Math.max(ru.top, chat.top, 0)) : null
    const e = document.activeElement
    return rot + ': scrollY=' + Math.round(scrollY) + ' foco=' + e.tagName + (e.id ? '#' + e.id : '') + ' "' + (e.textContent || '').trim().slice(0, 20) +
      '" diarioVisivel=' + Math.round(Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))) + 'px respostaVisivel=' + resp + 'px'
  }, rot)
  // Leitor rola até o campo e digita, como faria o jogador.
  await p.evaluate(() => { const t = document.getElementById('texto'); t.scrollIntoView({ block: 'center' }); t.focus() })
  await p.keyboard.type(texto, { delay: 0 })
  console.log(await estado('antes de enviar'))
  await p.keyboard.press('Enter'); await livre(); await p.waitForSelector('#revisar[open]')
  await p.evaluate(() => [...document.querySelectorAll('#revisar button')].find(b => b.textContent.includes('Confirmar')).click())
  await livre(); await p.waitForTimeout(800)
  console.log(await estado('após confirmar'))
  await p.screenshot({ path: process.argv[6], type: 'jpeg', quality: 78 })
  await b.close()
})().catch(e => { console.error('FALHA', e.message.slice(0, 200)); process.exitCode = 1 })

'use strict'
// Reprodução do achado de foco: confirmar etapa pelo teclado, digitar a próxima mensagem e pressionar Enter.
const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } })
  const posts = []
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.hostname !== '127.0.0.1') return r.abort()
    if (r.request().method() === 'POST') posts.push(u.pathname.replace(/[a-f0-9]{64}/, '<id>') + ' ' + (r.request().postData() || '').replace(/"(operacao|proposta)":"[^"]+",?/g, '').slice(0, 90))
    return r.continue()
  })
  const p = await ctx.newPage()
  const livre = () => p.waitForFunction(() => !document.body.classList.contains('ocupado'))
  const faixa = () => p.evaluate(() => document.querySelector('#alpha').innerText.split('\n').slice(0, 3).join(' · '))
  const ativo = () => p.evaluate(() => { const e = document.activeElement; return e.tagName + (e.id ? '#' + e.id : '') + ' "' + e.textContent.trim().slice(0, 25) + '"' })
  await p.goto(process.argv[2]); await p.waitForSelector('#alpha .prontidao')
  await p.selectOption('#alpha select', 'nucleo-05r3'); await p.check('#alpha input[type=checkbox]'); await p.click('#criar'); await livre()
  await p.focus('#texto'); await p.keyboard.type('Oi, Nara!'); await p.keyboard.press('Enter'); await livre()
  await p.waitForSelector('#revisar[open]')
  await p.keyboard.press('Tab'); console.log('na revisão, após Tab:', await ativo())
  await p.keyboard.press('Enter'); await livre(); await p.waitForTimeout(300)
  console.log('após confirmar pelo teclado:', await ativo(), '|', await faixa())
  posts.length = 0
  await p.keyboard.type('Quem é você?'); console.log('campo após digitar:', JSON.stringify(await p.inputValue('#texto')))
  await p.keyboard.press('Enter'); await p.waitForTimeout(300); await livre()
  console.log('após Enter:', await ativo(), '| revisão aberta:', !!(await p.$('#revisar[open]')), '|', await faixa())
  if (await p.$('#revisar[open]')) console.log('  revisão:', (await p.textContent('#revisar')).replace(/\s+/g, ' ').slice(0, 160))
  console.log('POSTs após confirmar:', posts)
  await p.screenshot({ path: process.argv[3], type: 'jpeg', quality: 78 })
  await b.close()
})().catch(e => { console.error('FALHA', e.message.slice(0, 200)); process.exitCode = 1 })

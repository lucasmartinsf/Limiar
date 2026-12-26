'use strict'
// Prova técnica: o modelo real usa as ferramentas novas? Repete cenas já jogadas, sem votação. Paga, com teto próprio.
const fs = require('node:fs')
const path = require('node:path')
const { turno } = require('./mestre')
const { cotar, criarIA, modelo } = require('./ia')
const { dolar, pedirChave, perguntar, explicar } = require('./terminal')

const teto = 0.05

async function provar({ dados, pedir, dizer }) {
  const respostas = []
  for (const [i, { cena, vez }] of dados.cenas.flatMap(cena => Array.from({ length: cena.vezes ?? 1 }, (_, v) => ({ cena, vez: v + 1 }))).entries()) {
    const partida = structuredClone(cena.partida)
    const inicio = Date.now()
    const r = { cena: cena.id, vez }
    try {
      Object.assign(r, await turno({ aventura: dados.mestre, anteriores: cena.anteriores, partida, fala: cena.fala, pedir }))
    } catch (erro) {
      r.falha = erro.message
    }
    respostas.push({ ...r, ms: Date.now() - inicio })
    dizer((i + 1) + ': ' + (r.falha ? 'falhou, ' + (explicar({ message: r.falha }) ?? r.falha) : 'ok'))
    // Chave, saldo ou teto: as próximas falhariam igual.
    if (['HTTP_401', 'HTTP_402', 'HTTP_403', 'TETO'].includes(r.falha)) break
  }
  return respostas
}

async function principal({ dados, pasta }) {
  const destino = path.join(pasta, 'prova-resultado.json')
  const caixa = { teto, itens: [] }
  const preco = await cotar()
  console.log('\nLimiar, prova técnica do mestre\nModelo: GPT-6 Luna (' + modelo + ', rota ' + preco.tag + ')')
  console.log('O esperado é menos de US$ 0,01. O programa para sozinho em ' + dolar(teto, 2) + '.')
  const chave = await pedirChave()
  if (!/^sk-or-/.test(chave)) throw new Error('Isso não parece uma chave da OpenRouter (ela começa com sk-or-). Nada foi gasto.')
  if (!['s', 'sim'].includes(await perguntar('Começar a prova paga? (s/n) '))) throw new Error('Cancelado. Nada foi gasto.')
  const { pedir, gasto } = criarIA({ chave, preco, caixa })
  const respostas = await provar({ dados, pedir, dizer: t => console.log(t) })
  fs.writeFileSync(destino, JSON.stringify({ tipo: 'limiar-prova', versao: dados.versao, modelo, caixa, respostas }, null, 1))
  console.log('\nPronto. Gasto: ' + dolar(gasto(), 4) + '. Mande este arquivo na conversa:\n\n  ' + destino)
}

module.exports = { principal, provar }

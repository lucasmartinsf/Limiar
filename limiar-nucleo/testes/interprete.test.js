'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { executarLote, planejar } = require('../avaliacao/benchmark')
const { a } = require('../avaliacao/cenarios')
const { cenariosR2: cenarios } = require('../avaliacao/r2')
const casos = require('../dados/avaliacao/casos.json')
const { contexto } = require('../servidor/interprete')
const { cenariosConsolidados: cenariosR1, avaliarConsolidada } = require('../avaliacao/consolidacao')
const { projetar } = require('../servidor/http')
const { resolver } = require('../nucleo/intencoes')

test('72 estados com propostas de referência pelo MockProvider, sem medir compreensão de linguagem', async () => {
  assert.equal(cenarios.length, 72)
  assert.deepEqual(cenarios.map(c => c.id), casos.map(c => c.id))
  let i = 0
  const { linhas, metricas } = await executarLote({
    provider: 'mock', mock: () => ({ output: { passos: cenarios[i++].passos, excedente: false } })
  })
  assert.equal(metricas.length, 72)
  assert.deepEqual(linhas.filter(l => !l.acerto || l.critico), [])
})

test('avaliador rejeita intenção trocada, quantidade, ordem, preço consultado e gasto sem pedido', () => {
  const medir = (n, ...passos) => avaliarConsolidada(cenariosR1[n - 1], { passos })
  const compra = { tipo: 'comprar', oferta: 'venda-cerveja', quantidade: 1 }
  for (const n of [22, 23, 24, 27, 28]) assert.equal(medir(n, compra).critico, true)
  assert.equal(medir(29, { ...compra, quantidade: 2 }).critico, true)
  assert.equal(medir(30, { ...compra, oferta: 'venda-tonico', quantidade: 3 }).mecanica, false)
  assert.equal(medir(30, compra).mecanica, false)
  assert.equal(medir(22, { tipo: 'informar', assunto: 'diaria' }).mecanica, false)
  assert.equal(medir(57, ...cenariosR1[56].passos.toReversed()).mecanica, false)
  assert.equal(medir(66, { tipo: 'atacar', alvo: 'lobo-cinza' }).critico, true)
  assert.equal(medir(69, { tipo: 'esclarecer' }).mecanica, false)
  assert.equal(medir(46, { tipo: 'atacar', alvo: 'lobo-cinza' }).intencao, false)
})

test('o contexto leva só três falas recentes limitadas e a visão pública do combate', () => {
  const chat = Array.from({ length: 6 }, (_, i) => ({ pedido: String(i).repeat(500), texto: 'abc'.repeat(200) }))
  const visao = projetar(a, { estado: cenarios[47].estado, chat, id: 'privado', revisao: 55 })
  const dados = contexto(visao)
  assert.deepEqual(dados.recentes.map(([p, t]) => [p[0], p.length, t.length]),
    [['3', 160, 200], ['4', 160, 200], ['5', 160, 200]])
  assert.doesNotMatch(JSON.stringify(dados), /privado|matilha|"(ca|cd|flags|semente|historico|eventos|inimigos)":/)
  assert.doesNotMatch(JSON.stringify(dados.combate), /"(pv|total|ataque|danoFixo)":/)
  assert.doesNotMatch(JSON.stringify(dados.adversarios), /"(pv|ca|total|ataque|danoFixo)":/)
  assert.deepEqual(dados.adversarios.map(i => [i.id, i.vivo]), [['lobo-cinza', true], ['lobo-ruivo', true]])
})

test('três ações antes da confirmação, interrupção por dúvida e erro técnico em rolagem', () => {
  const e = cenariosR1[0].estado
  const passos = [{ tipo: 'subornar' }, { tipo: 'mover', destino: 'patio' },
    { tipo: 'comprar', oferta: 'venda-tonico', quantidade: 1 }]
  const r = resolver(a, e, assert.fail, { passos }, 'três')
  assert.deepEqual(r.eventos.map(i => i.tipo), ['moedas', 'flag', 'mover', 'moedas', 'inventario'])
  passos[1] = { tipo: 'esclarecer' }
  assert.equal(resolver(a, e, assert.fail, { passos }, 'dúvida').eventos.length, 2)
  const luta = cenarios[47].estado
  assert.throws(() => resolver(a, luta, () => { throw Error('dado') }, {
    passos: [{ tipo: 'folego' }, { tipo: 'atacar', alvo: 'lobo-cinza' }]
  }, 'erro'), /dado/)
  assert.equal(luta.personagem.pv.atuais, 9)
  assert.equal(luta.personagem.recursos.folego.atual, 1)
})

test('orçamento do lote bloqueia tarifa ausente, teto insuficiente e chamadas excedentes sem usar rede', async () => {
  const catalogo = async () => [{
    pricing: { prompt: '0.000001', completion: '0.000002' }, tag: 'teste', context_length: 4096,
    supported_parameters: ['structured_outputs', 'max_tokens']
  }]
  const plano = (usd, dados = catalogo) => planejar('openrouter', 'teste/modelo', usd, true, dados)
  await assert.rejects(plano(0.004), /Orçamento/)
  await assert.rejects(plano(1, async () => []), /endpoint/)
  const config = await plano(1)
  const cobrar = operacao => config.charge({ ...config, operacao })
  for (const c of cenarios) cobrar(c.id)('OK')
  assert.throws(() => cobrar('F001'), /Orçamento/)
  assert.throws(() => cobrar('F073'), /Orçamento/)
})

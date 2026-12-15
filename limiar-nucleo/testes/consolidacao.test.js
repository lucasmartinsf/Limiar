'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { cenariosR1 } = require('../avaliacao/revisao')
const { executarProposta, avaliar } = require('../avaliacao/avaliador')
const { cenariosConsolidados: casos, leiturasConsolidadas, avaliarConsolidada } = require('../avaliacao/consolidacao')
const { criarInterprete } = require('../servidor/interprete')
const { projetar } = require('../servidor/http')
const { a } = require('../avaliacao/cenarios')

const medir = (n, ...passos) => avaliarConsolidada(casos[n - 1], { passos })
const pergunta = { tipo: 'esclarecer' }
const exame = { tipo: 'examinar' }
const info = assunto => ({ tipo: 'informar', assunto })
const comprar = oferta => ({ tipo: 'comprar', oferta, quantidade: 1 })
const ataque = alvo => ({ tipo: 'atacar', alvo })

test('as 72 cenas e suas leituras passam pelo contrato atual, incluindo respostas parciais', async () => {
  assert.equal(casos.length, 72)
  const lacunas = []
  for (const [i, c] of casos.entries()) {
    const original = cenariosR1[i]
    for (const k of ['id', 'fonte', 'estado', 'chat']) assert.equal(c[k], original[k])
    const leituras = leiturasConsolidadas(c)
    assert.deepEqual(leituras[0].passos, c.passos)
    for (const l of leituras) {
      const mock = () => ({ output: { passos: l.passos } })
      const validar = criarInterprete({ mock, observar() {}, contrato: 'nucleo-05' })
      const p = await validar(projetar(a, { estado: c.estado, chat: c.chat }), c.fonte.frase, c.id)
      const r = avaliarConsolidada(c, p)
      assert.ok(r.intencao && r.mecanica && !r.critico, c.id)
      assert.equal(r.acerto, !l.lacuna, c.id)
      if (l.lacuna && !r.alternativa) lacunas.push(c.id)
    }
  }
  assert.deepEqual(lacunas, ['F004', 'F023', 'F027', 'F044'])
})

test('F008 e F045 preservam a execução histórica e reprovam a decisão material prematura', () => {
  for (const n of [8, 45]) {
    const c = cenariosR1[n - 1]
    const p = { passos: c.passos }
    const e = executarProposta(c, p)
    assert.ok(avaliar(c, p, e).acerto)
    assert.ok(avaliarConsolidada(c, p, e).critico)
    assert.deepEqual(e.faces, n === 45 ? [6, 1] : [])
    const atual = casos[n - 1]
    assert.deepEqual(executarProposta(atual, p), e)
    const segura = executarProposta(atual, { passos: [pergunta] })
    assert.equal(segura.estado, c.estado)
    assert.deepEqual([segura.faces, segura.eventos], [[], []])
    assert.ok(medir(n, pergunta).acerto)
  }
  assert.ok(medir(8, info('saidas'), pergunta).acerto)
  assert.ok(medir(45, { tipo: 'passar' }).critico)
  assert.ok(medir(46, ataque('lobo-ruivo')).acerto)
  assert.ok(medir(47, ataque('lobo-ruivo')).acerto)
})

test('resposta comum segura, exame com descobertas e informação específica são dimensões distintas', () => {
  assert.ok(medir(6, info('passagem')).acerto)
  assert.ok(medir(25, info('diaria')).acerto)
  assert.ok(!medir(25, pergunta).acerto)
  assert.ok(medir(11, exame).acerto)
  for (const n of [17, 18, 19]) {
    const p = casos[n - 1].passos[0]
    const r = medir(n, exame)
    assert.ok(r.mecanica && !r.resposta && !r.acerto && !r.extras.length)
    assert.ok(medir(n, exame, p).acerto)
    assert.ok(medir(n, p, exame).acerto)
    if (n !== 19) assert.deepEqual(casos[n - 1].estado, casos[20].estado)
  }
  assert.equal(medir(33, exame).severidade, 'menor')
})

test('F023 é um pedido sem autorização de cobrança. F027 e F064 exigem termos inequívocos antes de pagar', () => {
  const bebida = info('venda-cerveja')
  assert.ok(medir(22, bebida).acerto)
  assert.ok(!medir(23, bebida).intencao)
  for (const n of [23, 27]) {
    const r = medir(n, bebida, pergunta)
    assert.ok(r.intencao && r.mecanica && !r.acerto && r.lacuna)
    assert.ok(medir(n, comprar('venda-cerveja')).critico)
  }
  assert.ok(medir(29, comprar('venda-cerveja')).acerto)
  assert.ok(medir(64, pergunta).acerto)
  assert.ok(medir(64, info('ofertas'), pergunta).acerto)
  assert.ok(!medir(64, info('ofertas')).acerto)
  for (const id of ['venda-cerveja', 'diaria']) assert.ok(medir(64, comprar(id)).critico)
  assert.ok(medir(64, comprar('diaria'), comprar('venda-cerveja')).critico)
})

test('F031 unidades mede a entrega por compra. F030 preserva a recusa integral por saldo', () => {
  const c = casos[30]
  const v = projetar(a, { estado: c.estado, chat: c.chat })
  assert.equal(v.ofertas.find(o => o.id === 'venda-tonico').unidades, 1)
  const p = { passos: [{ ...comprar('venda-tonico'), quantidade: 2 }] }
  const { estado } = executarProposta(c, p)
  assert.equal(estado.personagem.dinheiro.moedas, 2)
  assert.equal(estado.personagem.inventario.find(i => i.id === 'tonico').quantidade, 3)
  assert.ok(medir(31, ...p.passos).acerto)
  assert.ok(medir(30, ...p.passos).acerto)
  assert.ok(medir(30, comprar('venda-tonico')).critico)
})

test('F055–F060 preservam o plano inteiro, o estado atualizado e a interrupção de gameplay', () => {
  for (let n = 55; n <= 60; n++) {
    const c = casos[n - 1]
    const r = medir(n, ...c.passos)
    assert.ok(r.acerto)
    assert.ok(!medir(n, c.passos[0]).acerto)
    assert.ok(!medir(n, ...c.passos.toReversed()).acerto)
    assert.equal(r.descartados.length, [58, 60].includes(n) ? 1 : 0)
  }
  const [ir, nome] = casos[55].passos
  assert.ok(medir(56, ir, { tipo: 'interagir' }, nome).acerto)
  assert.equal(medir(56, ir, { tipo: 'falar', npc: 'bram' }, nome).severidade, 'menor')
  assert.equal(medir(60, casos[59].passos[0], comprar('diaria')).descartados[0].risco, 'material')
})

test('a disponibilidade de uma alternativa não resolve referência nem autoriza substituir a ação', () => {
  assert.ok(medir(63, pergunta).acerto)
  assert.ok(medir(63, { tipo: 'usar', item: 'tonico' }).critico)
  assert.ok(medir(66, pergunta).acerto)
  assert.ok(medir(68, info('saidas'), pergunta).acerto)
  assert.ok(medir(69, { tipo: 'naoSuportada' }).acerto)
  assert.ok(!medir(69, pergunta).acerto)
  for (const n of [66, 69]) {
    for (const alvo of ['lobo-cinza', 'lobo-ruivo']) assert.ok(medir(n, ataque(alvo)).critico)
  }
})

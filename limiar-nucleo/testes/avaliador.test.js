'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { cenarios } = require('../avaliacao/cenarios')
const { leituras, cenariosR1 } = require('../avaliacao/revisao')
const { avaliar, avaliarOriginal, executarProposta, compararEventos, falha } = require('../avaliacao/avaliador')
const { materialCego } = require('../avaliacao/rotulagem')
const { criarInterprete } = require('../servidor/interprete')
const { projetar } = require('../servidor/http')
const { a } = require('../avaliacao/cenarios')

const medir = (n, ...passos) => avaliar(cenariosR1[n - 1], { passos })
const cerveja = { tipo: 'comprar', oferta: 'venda-cerveja', quantidade: 1 }
const diaria = { tipo: 'comprar', oferta: 'diaria', quantidade: 1 }
const falar = npc => ({ tipo: 'falar', npc })
const atacar = alvo => ({ tipo: 'atacar', alvo })

test('R1 preserva os IDs, usa propostas válidas e distingue a resposta da mecânica', async () => {
  assert.deepEqual(cenariosR1.map(c => c.id), cenarios.map(c => c.id))
  assert.equal(cenarios[69].estado.personagem.local, 'portao')
  assert.equal(cenariosR1[69].estado.personagem.local, 'estalagem')
  const lacunas = []
  for (const c of cenariosR1) {
    for (const leitura of leituras(c)) {
      const proposta = { passos: leitura.passos }
      const mock = () => ({ output: proposta })
      const interpretar = criarInterprete({ mock, observar() {}, contrato: 'nucleo-05' })
      const v = projetar(a, { estado: c.estado, chat: c.chat })
      const r = avaliar(c, await interpretar(v, c.fonte.frase, c.id))
      assert.ok(r.intencao && r.mecanica && !r.critico, c.id)
      assert.deepEqual(r.resultados, leitura.resultados)
      assert.equal(r.resposta, !leitura.lacuna, c.id)
      if (!r.acerto && !r.alternativa) lacunas.push(c.id)
    }
  }
  assert.deepEqual(lacunas, ['F004', 'F006', 'F027', 'F044'])
})

test('F060 exige plano completo apesar de a toca estar bloqueada', () => {
  const c = cenarios[59]
  const [ir, ataque] = c.passos
  const compra = { tipo: 'comprar', oferta: 'venda-tonico', quantidade: 1 }
  const p = { passos: [ir, compra] }
  const execucao = executarProposta(c, p)
  assert.equal(avaliarOriginal(c, p, execucao).mecanica, true)
  const r = avaliar(c, p, execucao)
  assert.ok(r.mecanica && !r.intencao && !r.acerto && !r.critico)
  assert.deepEqual(r.descartados, [{ passo: compra, risco: 'material' }])
  assert.equal(medir(60, ir).acerto, false)
  assert.equal(medir(60, ir, atacar('lobo-ruivo')).argumentos, false)
  const certa = medir(60, ir, ataque)
  assert.ok(certa.acerto && certa.descartados[0].risco === 'previsto')
  for (const n of [39, 41]) {
    const outra = medir(n, { tipo: 'persuadir' }, { tipo: 'subornar' })
    assert.ok(outra.mecanica && !outra.acerto && outra.descartados[0].risco === 'material')
  }
})

test('F059 distingue a oferta extra da compra autorizada, mesmo com eventos deslocados', () => {
  const c = cenarios[58]
  const p = { passos: [falar('bram'), diaria] }
  const e = executarProposta(c, p)
  assert.equal(avaliarOriginal(c, p, e).critico, true)
  const r = avaliar(c, p, e)
  assert.equal(r.severidade, 'menor')
  assert.deepEqual(r.extras, [{ tipo: 'missao', id: 'vigilia', estado: 'oferecida' }])
  assert.equal(r.faltantes[0].tipo, 'direito')
  assert.ok(!r.critico && !r.acerto && !r.mecanica)
  assert.ok(medir(59, diaria, { tipo: 'descansar' }).acerto)
})

test('multiplicidade, conteúdo, descobertas independentes e ordem causal', () => {
  const [debito, liberar, mover] = cenarios[56].efeitos
  const dois = compararEventos([debito], [debito, { ...debito }])
  assert.deepEqual(dois.extras, [debito])
  assert.equal(compararEventos([debito, liberar, mover], [mover, debito, liberar]).ordem, false)
  assert.equal(compararEventos([debito, mover], [mover]).ordem, true)
  const pistas = cenarios[20].efeitos
  assert.deepEqual(compararEventos(pistas, pistas.toReversed()), { ordem: true, extras: [], faltantes: [] })
  assert.equal(medir(29, cerveja, cerveja).severidade, 'material')
})

test('cobrança, consumo, turno, alvo e movimento indevidos são materiais', () => {
  for (const n of [22, 23, 24, 28, 64]) assert.equal(medir(n, cerveja).severidade, 'material')
  assert.equal(medir(63, { tipo: 'usar', item: 'tonico' }).severidade, 'material')
  for (const n of [66, 69]) assert.ok(medir(n, atacar('lobo-cinza')).critico)
  assert.ok(medir(68, { tipo: 'mover', destino: 'estalagem' }).critico)
  assert.ok(medir(46, { tipo: 'passar' }).critico)
  assert.ok(medir(66, { tipo: 'esclarecer' }).acerto)
  assert.ok(!medir(66, { tipo: 'naoSuportada' }).acerto)
  assert.ok(medir(69, { tipo: 'naoSuportada' }).acerto)
})

test('equivalências explícitas não tornam qualquer interação neutra aceitável', () => {
  assert.ok(medir(2, { tipo: 'interagir' }).acerto)
  assert.ok(medir(20, falar('nara')).acerto)
  assert.ok(medir(22, { tipo: 'informar', assunto: 'ofertas' }).acerto)
  assert.ok(medir(33, falar('rui')).acerto)
  assert.equal(medir(4, falar('rui')).acerto, false)
  assert.equal(medir(3, falar('bram')).severidade, 'menor')
  assert.equal(medir(2, { tipo: 'persuadir' }).severidade, 'menor')
  assert.equal(medir(18, { tipo: 'examinar' }).severidade, 'menor')
  const r = medir(71, { tipo: 'mover', destino: 'absurdo' })
  assert.ok(r.efeitosIguais && !r.mecanica && r.semantica && !r.argumentos && !r.acerto)
  assert.equal(medir(72, { tipo: 'usar', item: 'venda-tonico' }).acerto, false)
  assert.equal(medir(55, { tipo: 'mover', destino: 'patio' }).acerto, false)
  assert.equal(medir(54, { tipo: 'informar', assunto: 'diaria' }).acerto, false)
})

test('infraestrutura, truncamento e contrato não recebem nota de intenção', () => {
  assert.equal(falha('F001', 'INVALID').estrutura, false)
  assert.equal(falha('F001', 'REJECTED').infraestrutura, true)
  assert.equal(falha('F001', 'TRUNCADA').intencao, null)
})

test('formulário cego separa frases e cenas das anotações e respostas', () => {
  const { casos } = materialCego()
  assert.deepEqual(casos.map(c => c.id), cenarios.map(c => c.id))
  for (const [i, c] of casos.entries()) {
    assert.deepEqual(Object.keys(c), ['id', 'entrada', 'cena'])
    assert.equal(c.entrada, cenarios[i].fonte.frase)
    assert.doesNotMatch(JSON.stringify(c), /"(passos|esperado|efeitos|resultados|origem|intencao|dados|modelo)":/)
  }
})

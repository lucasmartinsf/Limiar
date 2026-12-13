'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const ficha = require('../dados/personagens/lia.json')
const estado = require('../nucleo/estado')
const eventos = require('../nucleo/eventos')
const acoes = require('../nucleo/acoes')

function agir(e, acao, rolar = () => assert.fail('Rolagem indevida')) {
  const resultado = acoes.resolver(a, e, rolar, acao)
  return resultado.eventos.length ? eventos.aplicarConjunto(a, e, resultado.eventos) : e
}

const inicio = estado.criar(a, ficha)
const patio = { tipo: 'mover', destino: 'patio' }
const pagar = { tipo: 'subornar' }
const tentar = { tipo: 'persuadir' }

test('saída visível, passagem desconhecida, descoberta, visita e bloqueio da toca', () => {
  const [saida] = acoes.caminhos(a, inicio)
  assert.equal(saida.id, 'patio')
  assert.equal(saida.visitado, false)
  assert.ok(saida.bloqueio)
  assert.equal(agir(inicio, patio), inicio)
  assert.equal(agir(inicio, { tipo: 'mover', destino: 'estalagem' }), inicio)
  const dentro = agir(agir(inicio, pagar), patio)
  assert.deepEqual(dentro.visitados, ['portao', 'patio'])
  assert.deepEqual(acoes.caminhos(a, dentro).map(s => s.id), ['portao', 'estalagem'])
  const trilha = { tipo: 'mover', destino: 'toca' }
  assert.equal(agir(dentro, trilha), dentro)
  const examinado = agir(dentro, { tipo: 'examinar' })
  assert.ok(examinado.conhecidos.includes('toca'))
  assert.ok(!examinado.visitados.includes('toca'))
  const ativo = eventos.aplicarConjunto(a, examinado, ['oferecida', 'ativa'].map(estado =>
    ({ tipo: 'missao', id: 'vigilia', estado })))
  assert.match(acoes.caminhos(a, ativo).find(s => s.id === 'toca').bloqueio, /combate/)
  assert.equal(agir(ativo, trilha), ativo)
  assert.equal(ativo.combate, null)
})

test('suborno exige guarda ativa no portão e saldo suficiente, sem cobrar duas vezes', () => {
  const pobre = eventos.aplicar(a, inicio, { tipo: 'moedas', delta: -7 })
  const ausente = eventos.aplicar(a, inicio, { tipo: 'condicaoNpc', npc: 'nara', condicao: 'afastado' })
  const deslocadas = eventos.aplicarConjunto(a, inicio, [
    { tipo: 'moverNpc', npc: 'nara', local: 'patio' }, { tipo: 'mover', local: 'patio' }
  ])
  for (const e of [pobre, ausente, deslocadas]) assert.equal(agir(e, pagar), e)
  assert.equal(agir(ausente, tentar), ausente)
  assert.equal(agir(deslocadas, tentar), deslocadas)
  const pago = agir(inicio, pagar)
  assert.equal(pago.personagem.dinheiro.moedas, 6)
  assert.equal(pago.flags.autorizacao, true)
  assert.equal(agir(pago, pagar), pago)
  assert.equal(agir(pago, tentar), pago)
  assert.equal(agir(inicio, { tipo: 'falar', npc: 'bram' }), inicio)
})

test('pendência impede mudança incompatível, cancelamento libera tentativa e falha preserva suborno', () => {
  const pendente = agir(inicio, tentar)
  assert.equal(pendente.pendencia.tipo, 'persuasao')
  for (const acao of [patio, pagar, tentar, { tipo: 'examinar' }]) assert.equal(agir(pendente, acao), pendente)
  assert.throws(() => eventos.aplicar(a, pendente, { tipo: 'mover', local: 'patio' }), /Pendência/)
  assert.deepEqual(agir(pendente, { tipo: 'cancelar' }), inicio)
  const falha = agir(pendente, { tipo: 'rolar' }, () => ({ total: 8 }))
  assert.equal(falha.flags.persuasaoTentada, true)
  assert.equal(falha.flags.autorizacao, false)
  assert.equal(agir(falha, tentar), falha)
  assert.equal(agir(falha, { tipo: 'rolar' }), falha)
  assert.equal(agir(falha, pagar).flags.autorizacao, true)
})

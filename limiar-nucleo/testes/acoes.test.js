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
  assert.equal(agir(examinado, trilha), examinado)
  assert.equal(acoes.caminhos(a, ativo).find(s => s.id === 'toca').bloqueio, null)
  assert.equal(agir(ativo, trilha, () => ({ total: 10 })).combate.encontro, 'matilha')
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

const comprar = (oferta, quantidade = 1) => ({ tipo: 'comprar', oferta, quantidade })
const diaria = comprar('diaria')
const descansar = { tipo: 'descansar' }
const dentro = agir(agir(inicio, pagar), patio)
const estalagem = agir(dentro, { tipo: 'mover', destino: 'estalagem' })

test('comércio valida oferta, quantidade, presença, saldo e entrega integral', () => {
  const tonico = comprar('venda-tonico', 2)
  const pago = agir(dentro, tonico)
  assert.equal(pago.personagem.dinheiro.moedas, 2)
  assert.equal(pago.personagem.inventario.find(i => i.id === 'tonico').quantidade, 3)
  assert.equal(agir(pago, tonico), pago)
  assert.equal(agir(estalagem, tonico), estalagem)
  assert.equal(agir(dentro, comprar('ausente')), dentro)
  assert.equal(agir(dentro, diaria), dentro)
  const ausente = eventos.aplicar(a, dentro, { tipo: 'condicaoNpc', npc: 'rui', condicao: 'afastado' })
  assert.equal(agir(ausente, tonico), ausente)
  assert.deepEqual(acoes.ofertas(a, ausente), [])
  for (const qtd of [0, -1, 0.5, '2', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => acoes.validar(comprar('venda-tonico', qtd), false))
    assert.equal(agir(dentro, comprar('venda-tonico', qtd)), dentro)
  }
  assert.equal(agir(dentro, comprar('venda-tonico', Number.MAX_SAFE_INTEGER)), dentro)
  assert.equal(agir(estalagem, comprar('diaria', 2)), estalagem)
  const bramFora = eventos.aplicar(a, dentro, { tipo: 'moverNpc', npc: 'bram', local: 'patio' })
  assert.equal(agir(bramFora, diaria), bramFora)
})

test('tônico consome uma unidade apenas quando há cura, respeitando o máximo', () => {
  const usar = { tipo: 'usar', item: 'tonico' }
  assert.equal(agir(inicio, usar), inicio)
  for (const perda of [1, 6]) {
    const ferida = eventos.aplicar(a, inicio, { tipo: 'pv', delta: -perda })
    const curada = agir(ferida, usar)
    assert.equal(curada.personagem.pv.atuais, Math.min(12, 12 - perda + 4))
    assert.equal(curada.personagem.inventario.some(i => i.id === 'tonico'), false)
    assert.equal(agir(curada, usar), curada)
  }
})

test('descanso exige Bram, local e diária única, recupera somente o previsto e atravessa meia-noite', () => {
  const ferida = eventos.aplicarConjunto(a, estalagem, [
    { tipo: 'pv', delta: -8 }, { tipo: 'recurso', recurso: 'folego', delta: -1 },
    { tipo: 'avancarRelogio', minutos: 780 }
  ])
  assert.equal(agir(ferida, descansar), ferida)
  const reserva = agir(ferida, diaria)
  assert.equal(reserva.personagem.dinheiro.moedas, 3)
  assert.equal(reserva.direitos.hospedagem, true)
  assert.deepEqual(reserva.personagem.pv, ferida.personagem.pv)
  assert.deepEqual(reserva.personagem.inventario, ferida.personagem.inventario)
  assert.equal(agir(reserva, diaria), reserva)
  const fora = agir(reserva, patio)
  assert.equal(agir(fora, descansar), fora)
  const ausente = eventos.aplicar(a, reserva, { tipo: 'condicaoNpc', npc: 'bram', condicao: 'afastado' })
  assert.equal(agir(ausente, descansar), ausente)
  const final = agir(reserva, descansar)
  assert.deepEqual(final.relogio, { dia: 2, minuto: 300 })
  assert.equal(final.personagem.pv.atuais, 12)
  assert.equal(final.personagem.recursos.folego.atual, 1)
  assert.equal(final.personagem.dinheiro.moedas, 3)
  assert.equal(final.direitos.hospedagem, false)
  assert.equal(agir(final, descansar), final)
})

test('a missão só avança com Bram, objetivo vencido e entrega no local de recompensa', () => {
  const falar = { tipo: 'falar', npc: 'bram' }
  const aceitar = { tipo: 'aceitar', missao: 'vigilia' }
  const entregar = { tipo: 'entregar', missao: 'vigilia' }
  assert.equal(agir(estalagem, aceitar), estalagem)
  const oferta = agir(estalagem, falar)
  assert.equal(oferta.missoes.vigilia, 'oferecida')
  const fora = agir(oferta, patio)
  assert.equal(agir(fora, aceitar), fora)
  const ativa = agir(oferta, aceitar)
  assert.equal(ativa.missoes.vigilia, 'ativa')
  assert.equal(agir(ativa, entregar), ativa)
  const vitoria = eventos.aplicar(a, ativa, { tipo: 'encontro', id: 'matilha', estado: 'vencido' })
  const pronta = agir(vitoria, falar)
  assert.equal(pronta.missoes.vigilia, 'pronta')
  const semBram = eventos.aplicar(a, pronta, { tipo: 'condicaoNpc', npc: 'bram', condicao: 'afastado' })
  assert.equal(agir(semBram, entregar), semBram)
  const longe = eventos.aplicar(a, agir(pronta, patio), { tipo: 'moverNpc', npc: 'bram', local: 'patio' })
  assert.equal(agir(longe, entregar), longe)
  const paga = agir(pronta, entregar)
  assert.equal(paga.personagem.dinheiro.moedas, 12)
  assert.equal(paga.missoes.vigilia, 'concluida')
  assert.equal(agir(paga, entregar), paga)
  assert.deepEqual(agir(vitoria, entregar), paga)
})
